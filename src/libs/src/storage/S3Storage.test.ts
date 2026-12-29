import { once } from 'node:events';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { describe, expect, it } from 'vitest';
import { createS3Storage } from './S3Storage';

describe(createS3Storage, () => {
  it('streams a known-length upload and forwards a bounded range to a gateway', async () => {
    let stored = '';
    let length: string | undefined;
    let range: string | undefined;
    const server = createServer(async (request, response) => {
      if (request.method === 'PUT') {
        length = request.headers['content-length'];
        stored = await text(request);
        response.end();
      } else {
        ({ range } = request.headers);
        response.writeHead(206, { 'Content-Range': 'bytes 1-3/6', 'Content-Length': '3' });
        response.end(stored.slice(1, 4));
      }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Missing local storage address');
      }
      const storage = createS3Storage({
        endpoint: `http://127.0.0.1:${address.port}`,
        region: 'us-east-1',
        bucket: 'test',
        accessKeyId: 'local',
        secretAccessKey: 'fixture',
      });
      const chunks = Readable.from([Buffer.from('abc'), Buffer.from('def')]);
      const key = 'org/test/example/data';
      await storage.put({ key, body: { chunks, size: 6 } });

      expect(stored).toBe('abcdef');
      expect(length).toBe('6');

      const object = await storage.get(key, { start: 1, end: 3 });

      expect(range).toBe('bytes=1-3');
      expect(object?.size).toBe(3);

      if (!object) {
        throw new Error('Missing stored object');
      }

      await expect(text(object.body)).resolves.toBe('bcd');
    } finally {
      await server[Symbol.asyncDispose]();
    }
  });
});
