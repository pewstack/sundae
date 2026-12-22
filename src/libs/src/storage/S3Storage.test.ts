import { describe, expect, it } from 'vitest';
import { createS3Storage } from './S3Storage';

const connection = {
  endpoint: 'http://storage:8333',
  region: 'us-east-1',
  bucket: 'sundae',
  accessKeyId: 'local-access-key',
  secretAccessKey: 'local-secret-key',
};

describe(createS3Storage, () => {
  describe('signedUrl', () => {
    it('addresses the bucket as a path by default', async () => {
      const storage = createS3Storage(connection);

      const url = new URL(await storage.signedUrl({ key: 'logos/church.png', method: 'get' }));

      expect(url.host).toBe('storage:8333');
      expect(url.pathname).toBe('/sundae/logos/church.png');
    });

    it('addresses the bucket as a subdomain when path style is off', async () => {
      const storage = createS3Storage({ ...connection, forcePathStyle: false });

      const url = new URL(await storage.signedUrl({ key: 'logos/church.png', method: 'get' }));

      expect(url.host).toBe('sundae.storage:8333');
      expect(url.pathname).toBe('/logos/church.png');
    });

    it('signs the request with the given credentials', async () => {
      const storage = createS3Storage(connection);

      const url = new URL(await storage.signedUrl({ key: 'logos/church.png', method: 'get' }));

      expect(url.searchParams.get('X-Amz-Credential')).toContain('local-access-key');
      expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[\da-f]{64}$/u);
    });

    it('expires in fifteen minutes unless told otherwise', async () => {
      const storage = createS3Storage(connection);

      const url = new URL(await storage.signedUrl({ key: 'logos/church.png', method: 'get' }));

      expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
    });

    it('carries the requested expiry', async () => {
      const storage = createS3Storage(connection);

      const url = new URL(
        await storage.signedUrl({ key: 'logos/church.png', method: 'get', expiresInSeconds: 60 }),
      );

      expect(url.searchParams.get('X-Amz-Expires')).toBe('60');
    });

    it('signs an upload as a PUT', async () => {
      const storage = createS3Storage(connection);

      const url = new URL(await storage.signedUrl({ key: 'logos/church.png', method: 'put' }));

      expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('host');
      expect(url.pathname).toBe('/sundae/logos/church.png');
    });
  });
});
