import { once } from 'node:events';
import { mkdtempDisposable } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { RequestListener } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { buffer, text } from 'node:stream/consumers';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createFileStorage } from './FileStorage';
import { buildObjectKey } from './ObjectKey';
import { createS3Storage } from './S3Storage';

const key = buildObjectKey({
  owners: [{ type: 'org', id: 'test' }],
  resource: 'example',
  name: 'data',
});

const fileStorage = async () => {
  const directory = await mkdtempDisposable(path.join(tmpdir(), 'sundae-storage-'));
  onTestFinished(async () => {
    await directory.remove();
  });
  return createFileStorage({ directory: directory.path });
};

const gateway = async (handler: RequestListener) => {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  onTestFinished(async () => {
    await server[Symbol.asyncDispose]();
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Missing local storage address');
  }
  return createS3Storage({
    endpoint: `http://127.0.0.1:${address.port}`,
    region: 'us-east-1',
    bucket: 'test',
    accessKeyId: 'local',
    secretAccessKey: 'fixture',
  });
};

// One key per test. Exercise the SDK's real request and response streams over loopback.
const s3Storage = async () => {
  let stored: Buffer | undefined;
  let contentType: string | undefined;
  return await gateway(async (request, response) => {
    if (request.method === 'PUT') {
      const bytes = await buffer(request).catch(() => null);
      if (bytes) {
        stored = bytes;
        contentType = request.headers['content-type'];
        response.end();
      }
      return;
    }
    if (!stored) {
      response.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>');
      return;
    }
    if (contentType) {
      response.setHeader('Content-Type', contentType);
    }
    const range = /^bytes=(\d+)-(\d+)$/u.exec(request.headers.range ?? '');
    if (!range) {
      response.end(stored);
      return;
    }
    const start = Number(range[1]);
    const end = Math.min(Number(range[2]), stored.length - 1);
    if (start >= stored.length) {
      response.writeHead(416).end('<Error><Code>InvalidRange</Code></Error>');
      return;
    }
    response.statusCode = 206;
    response.setHeader('Content-Range', `bytes ${start}-${end}/${stored.length}`);
    response.end(stored.subarray(start, end + 1));
  });
};

async function* interrupted() {
  yield Buffer.from('part');
  throw new Error('Interrupted');
}

describe('ObjectStorage', () => {
  describe.each([
    { name: 'file', createStorage: fileStorage },
    { name: 'S3', createStorage: s3Storage },
  ])('$name', ({ createStorage }) => {
    it('reads a streamed upload in full and across chunk boundaries', async () => {
      const storage = await createStorage();
      const chunks = Readable.from([Buffer.from('abc'), Buffer.from('def')]);
      await storage.put({ key, body: { chunks, size: 6 }, contentType: 'text/plain' });

      const part = await storage.get(key, { start: 1, end: 3 });

      expect(part).toMatchObject({ contentType: 'text/plain', size: 3 });
      expect(part && (await text(part.body))).toBe('bcd');

      const whole = await storage.get(key);

      expect(whole).toMatchObject({ contentType: 'text/plain', size: 6 });
      expect(whole && (await text(whole.body))).toBe('abcdef');
    });

    it('reads whole strings and byte arrays without a range', async () => {
      const storage = await createStorage();
      await storage.put({ key, body: 'café' });
      const string = await storage.get(key);

      expect(string?.size).toBe(5);
      expect(string && (await text(string.body))).toBe('café');

      const bytes = Uint8Array.of(0, 128, 255);
      await storage.put({ key, body: bytes });
      const binary = await storage.get(key);

      expect(binary?.size).toBe(3);
      expect(binary && (await buffer(binary.body))).toStrictEqual(Buffer.from(bytes));
    });

    it('includes both bounds and stops at the last byte', async () => {
      const storage = await createStorage();
      await storage.put({ key, body: 'abc' });
      const first = await storage.get(key, { start: 0, end: 0 });

      expect(first?.size).toBe(1);
      expect(first && (await text(first.body))).toBe('a');

      const last = await storage.get(key, { start: 2, end: 99 });

      expect(last?.size).toBe(1);
      expect(last && (await text(last.body))).toBe('c');
      await expect(storage.get(key, { start: 3, end: 3 })).rejects.toThrow(RangeError);
    });

    it('distinguishes empty objects from missing keys', async () => {
      const storage = await createStorage();
      const range = { start: 0, end: 0 };

      await expect(storage.get(key, range)).resolves.toBeUndefined();

      await storage.put({ key, body: { chunks: Readable.from([]), size: 0 } });
      const empty = await storage.get(key);

      expect(empty?.size).toBe(0);
      expect(empty && (await text(empty.body))).toBe('');
      await expect(storage.get(key, range)).rejects.toThrow(RangeError);
    });

    it('rejects invalid byte offsets', async () => {
      const storage = await createStorage();

      await expect(storage.get(key, { start: -1, end: 1 })).rejects.toThrow(RangeError);
      await expect(storage.get(key, { start: 2, end: 1 })).rejects.toThrow(RangeError);
      await expect(storage.get(key, { start: 0, end: 1.5 })).rejects.toThrow(RangeError);
      await expect(storage.get(key, { start: 0, end: 2 ** 53 })).rejects.toThrow(RangeError);
    });

    it('preserves the previous object after an interrupted upload', async () => {
      const storage = await createStorage();
      await storage.put({ key, body: 'old', contentType: 'text/plain' });

      await expect(
        storage.put({ key, body: { chunks: interrupted(), size: 8 }, contentType: 'image/webp' }),
      ).rejects.toThrow('Interrupted');

      const original = await storage.get(key);

      expect(original?.contentType).toBe('text/plain');
      expect(original && (await text(original.body))).toBe('old');
    });

    it.each([0, 2, 4])('rejects three bytes for a declared size of %i', async (size) => {
      const storage = await createStorage();
      const chunks = Readable.from([Buffer.from('abc')]);

      await expect(storage.put({ key, body: { chunks, size } })).rejects.toThrow(RangeError);
      await expect(storage.get(key)).resolves.toBeUndefined();
    });
  });
});

describe(createS3Storage, () => {
  it('streams chunks to the gateway with a fixed content length', async () => {
    const first = Promise.withResolvers<Buffer>();
    let length: string | undefined;
    let stored = '';
    const storage = await gateway(async (request, response) => {
      length = request.headers['content-length'];
      request.once('data', first.resolve);
      stored = await text(request);
      response.end();
    });
    async function* chunks() {
      yield Buffer.from('abc');
      await first.promise;
      yield Buffer.from('def');
    }
    await storage.put({ key, body: { chunks: chunks(), size: 6 } });

    expect(length).toBe('6');
    expect(stored).toBe('abcdef');
  });

  it('refuses a whole object when a gateway ignores the range', async () => {
    const storage = await gateway((_request, response) => {
      response.end('abcdef');
    });

    await expect(storage.get(key, { start: 1, end: 3 })).rejects.toThrow('unexpected byte range');
  });

  it('refuses a partial response with the wrong offsets', async () => {
    const storage = await gateway((_request, response) => {
      response.writeHead(206, { 'Content-Range': 'bytes 0-2/6', 'Content-Length': '3' });
      response.end('abc');
    });

    await expect(storage.get(key, { start: 1, end: 3 })).rejects.toThrow('unexpected byte range');
  });
});
