import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { ObjectStorage } from './ObjectStorage';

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
    // Preserve the known content length for streaming uploads on compatible gateways.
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
      const { body } = putOptions;
      const content =
        typeof body === 'object' && 'chunks' in body
          ? { Body: Readable.from(body.chunks, { objectMode: false }), ContentLength: body.size }
          : { Body: body };
      await client.send(
        new PutObjectCommand({
          Bucket: options.bucket,
          Key: putOptions.key,
          ...content,
          ContentType: putOptions.contentType,
          CacheControl: putOptions.cacheControl,
        }),
      );
    },

    async get(key, range) {
      const response = await client
        .send(
          new GetObjectCommand({
            Bucket: options.bucket,
            Key: key,
            Range: range && `bytes=${range.start}-${range.end}`,
          }),
        )
        .catch((error: unknown) => {
          if (error instanceof NoSuchKey) {
            return null;
          }

          throw error;
        });

      return response?.Body
        ? {
            body: response.Body.transformToWebStream(),
            contentType: response.ContentType,
            size: response.ContentLength,
          }
        : undefined;
    },

    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: options.bucket, Key: key }));
    },
  };
};
