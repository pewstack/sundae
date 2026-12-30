import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFileStorage } from './FileStorage';

const read = async (body: ReadableStream<Uint8Array>) => {
  const chunks: Uint8Array[] = [];
  for await (const chunk of body) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
};

describe(createFileStorage, () => {
  let directory = '';

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'sundae-storage-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('reads back the bytes and the declared content type', async () => {
    const storage = createFileStorage({ directory });
    await storage.put({
      key: 'org/org-1/logo/abc.webp',
      body: 'image-bytes',
      contentType: 'image/webp',
    });

    const object = await storage.get('org/org-1/logo/abc.webp');

    expect(object?.contentType).toBe('image/webp');
    expect(object?.size).toBe(11);
    expect(object && (await read(object.body))).toBe('image-bytes');
  });

  it('reports nothing for a key that was never written', async () => {
    const storage = createFileStorage({ directory });

    await expect(storage.get('org/org-1/logo/missing.webp')).resolves.toBeUndefined();
  });

  it('replaces whatever the key held before', async () => {
    const storage = createFileStorage({ directory });
    await storage.put({ key: 'org/org-1/logo/abc.webp', body: 'first' });
    await storage.put({ key: 'org/org-1/logo/abc.webp', body: 'second' });

    const object = await storage.get('org/org-1/logo/abc.webp');

    expect(object && (await read(object.body))).toBe('second');
  });

  it('removes temporary files after a truncated upload', async () => {
    const storage = createFileStorage({ directory });
    const key = 'org/org-1/logo/abc.webp';
    const chunks = Readable.from([Buffer.from('part')]);
    const folder = path.join(directory, 'objects', path.dirname(key));

    await expect(storage.put({ key, body: { chunks, size: 8 } })).rejects.toThrow(RangeError);
    await expect(readdir(folder)).resolves.toStrictEqual([]);
  });

  it('streams a large file in cancellable chunks', async () => {
    const storage = createFileStorage({ directory });
    const key = 'org/org-1/logo/abc.webp';
    const bytes = new Uint8Array(1024 * 1024);
    await storage.put({ key, body: bytes });
    const object = await storage.get(key);
    if (!object) {
      throw new Error('Missing stored object');
    }
    const reader = object.body.getReader();
    const first = await reader.read();
    await reader.cancel();

    expect(first.value?.byteLength).toBeLessThan(bytes.byteLength);
    await expect(reader.read()).resolves.toMatchObject({ done: true });
  });

  it('forgets a removed object, and removing it twice is not an error', async () => {
    const storage = createFileStorage({ directory });
    await storage.put({ key: 'org/org-1/logo/abc.webp', body: 'image-bytes' });

    await storage.remove('org/org-1/logo/abc.webp');
    await storage.remove('org/org-1/logo/abc.webp');

    await expect(storage.get('org/org-1/logo/abc.webp')).resolves.toBeUndefined();
  });

  it('refuses a key that would climb out of the directory', async () => {
    const storage = createFileStorage({ directory });

    await expect(storage.put({ key: '../escaped.webp', body: 'x' })).rejects.toThrow(
      'Unsafe object key',
    );
    await expect(storage.get('org/org-1/../../escaped.webp')).rejects.toThrow('Unsafe object key');
    await expect(storage.remove('/etc/passwd')).rejects.toThrow('Unsafe object key');
  });
});
