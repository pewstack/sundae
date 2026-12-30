import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import type { GetObjectCommandOutput } from '@aws-sdk/client-s3';
import { prepareUpload, validateRange } from './ObjectStorage';
import type { ByteRange, ObjectStorage, StoredObject } from './ObjectStorage';

const partialSize = (range: ByteRange, response: GetObjectCommandOutput): number | undefined => {
  const match = /^bytes (\d+)-(\d+)\/(\d+)$/u.exec(response.ContentRange ?? '');
  if (response.$metadata.httpStatusCode !== 206 || !match) {
    return undefined;
  }
  const end = Math.min(range.end, Number(match[3]) - 1);
  const size = end - range.start + 1;
  if (Number(match[1]) !== range.start || Number(match[2]) !== end || size <= 0) {
    return undefined;
  }
  return response.ContentLength === undefined || response.ContentLength === size ? size : undefined;
};

/**
 * Opens a store backed by any S3-compatible service: SeaweedFS and MinIO
 * locally, AWS S3 or Cloudflare R2 in a hosted deployment.
 * @param options - Connection settings.
 * @param options.endpoint - Base URL of the S3 API.
 * @param options.region - Region the requests are signed for.
 * @param options.bucket - Bucket every key resolves against.
 * @param options.accessKeyId - Access key the client signs with.
 * @param options.secretAccessKey - Secret key the client signs with.
 * @param options.forcePathStyle - Addresses the bucket as a URL path rather than a subdomain. Gateways need it; AWS and R2 do not.
 * @returns An `ObjectStorage` over the bucket.
 */
export const createS3Storage = (options: {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}): ObjectStorage => {
  const client = new S3Client({
    endpoint: options.endpoint,
    // Optional checksum trailers would replace the stream's Content-Length with aws-chunked.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    region: options.region,
    credentials: {
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
    },
    forcePathStyle: options.forcePathStyle ?? true,
  });

  return {
    async put(putOptions) {
      const input = {
        Bucket: options.bucket,
        Key: putOptions.key,
        ContentType: putOptions.contentType,
        CacheControl: putOptions.cacheControl,
      };
      const upload = await prepareUpload(putOptions.body);
      if (upload.size === undefined) {
        await client.send(
          new PutObjectCommand({ ...input, Body: upload.body, ChecksumAlgorithm: 'CRC32' }),
        );
        return;
      }

      const controller = new AbortController();
      const stream = Readable.from(upload.body, { objectMode: false });
      stream.once('error', (error) => {
        controller.abort(error);
      });
      try {
        await client.send(
          new PutObjectCommand({ ...input, Body: stream, ContentLength: upload.size }),
          { abortSignal: controller.signal },
        );
      } catch (error) {
        throw stream.errored ?? error;
      } finally {
        stream.destroy();
      }
    },

    async get(key, range): Promise<StoredObject | undefined> {
      const bounds = validateRange(range);
      const response = await client
        .send(
          new GetObjectCommand({
            Bucket: options.bucket,
            Key: key,
            Range: bounds && `bytes=${bounds.start}-${bounds.end}`,
          }),
        )
        .catch((error: unknown) => {
          if (error instanceof NoSuchKey) {
            return null;
          }
          if (
            bounds &&
            error instanceof S3ServiceException &&
            error.$metadata.httpStatusCode === 416
          ) {
            throw new RangeError('Range starts beyond the last byte', { cause: error });
          }

          throw error;
        });

      if (!response?.Body) {
        return undefined;
      }
      const body = response.Body.transformToWebStream();
      const size = bounds ? partialSize(bounds, response) : response.ContentLength;
      if (bounds && size === undefined) {
        await body.cancel();
        throw new Error('Storage gateway returned an unexpected byte range');
      }
      return { body, contentType: response.ContentType, size };
    },

    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: options.bucket, Key: key }));
    },
  };
};
