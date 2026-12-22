import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { SignedObjectStorage } from './ObjectStorage';

/** Long enough for a browser to follow the link, short enough that sharing it is useless */
const defaultExpiresInSeconds = 15 * 60;

/**
 * Opens a store backed by any S3-compatible service: SeaweedFS and MinIO
 * locally, AWS S3 or Cloudflare R2 in a hosted deployment.
 * @param options Connection settings.
 * @param options.endpoint Base URL of the S3 API.
 * @param options.region Region the requests are signed for.
 * @param options.bucket Bucket every key resolves against.
 * @param options.accessKeyId Access key the client signs with.
 * @param options.secretAccessKey Secret key the client signs with.
 * @param options.forcePathStyle Addresses the bucket as a URL path rather than a subdomain. Gateways need it; AWS and R2 do not.
 * @returns An `ObjectStorage` over the bucket.
 */
export const createS3Storage = (options: {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}): SignedObjectStorage => {
  const client = new S3Client({
    endpoint: options.endpoint,
    region: options.region,
    credentials: {
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
    },
    forcePathStyle: options.forcePathStyle ?? true,
  });

  return {
    async put(putOptions) {
      await client.send(
        new PutObjectCommand({
          Bucket: options.bucket,
          Key: putOptions.key,
          Body: putOptions.body,
          ContentType: putOptions.contentType,
          CacheControl: putOptions.cacheControl,
        }),
      );
    },

    async get(key) {
      const response = await client
        .send(new GetObjectCommand({ Bucket: options.bucket, Key: key }))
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

    async signedUrl(signOptions) {
      const command =
        signOptions.method === 'put'
          ? new PutObjectCommand({ Bucket: options.bucket, Key: signOptions.key })
          : new GetObjectCommand({ Bucket: options.bucket, Key: signOptions.key });

      return await getSignedUrl(client, command, {
        expiresIn: signOptions.expiresInSeconds ?? defaultExpiresInSeconds,
      });
    },
  };
};
