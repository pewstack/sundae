import type { ReadStream } from 'node:fs';
import { mkdir, mkdtempDisposable, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isObjectKeySegment } from './ObjectKey';
import { prepareUpload, validateRange } from './ObjectStorage';
import type { ObjectStorage, StoredObject } from './ObjectStorage';

const toPath = (options: { directory: string; folder: string; key: string }) => {
  const segments = options.key.split('/');
  if (segments.length === 0 || !segments.every(isObjectKeySegment)) {
    throw new Error('Unsafe object key');
  }

  // The segment check already rules out climbing out of the directory. Resolve
  // the path anyway and confirm where it landed, so the driver is safe on its
  // own terms rather than on its caller's, and so a reader of this file sees
  // the guarantee rather than having to follow the key convention to find it.
  const root = path.resolve(options.directory, options.folder);
  const file = path.resolve(root, ...segments);
  if (!file.startsWith(`${root}${path.sep}`)) {
    throw new Error('Unsafe object key');
  }

  return file;
};

const readContentType = (metadata: unknown) => {
  const value =
    typeof metadata === 'object' && metadata !== null && 'contentType' in metadata
      ? metadata.contentType
      : undefined;
  return typeof value === 'string' ? value : undefined;
};

const readBody = (stream: ReadStream) => {
  const iterator: AsyncIterator<Uint8Array> = stream.iterator();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) {
        controller.close();
      } else {
        controller.enqueue(next.value);
      }
    },
    cancel() {
      stream.destroy();
    },
  });
};

/**
 * Keeps objects in a directory on the machine running the application.
 *
 * This is the single-node backend: no bucket, no credentials, nothing to run
 * beside the application. It suits a small self-hosted deployment and the test
 * suites, which must not need a storage service. Content types are kept beside
 * the bytes rather than guessed from the name, so a read returns what the
 * write declared. It mints no URLs: a browser reaches these objects through
 * the application.
 * @param options - Driver settings.
 * @param options.directory - Directory the objects are kept under.
 * @returns Storage over that directory.
 */
export const createFileStorage = (options: { directory: string }): ObjectStorage => {
  const objectPath = (key: string) =>
    toPath({ directory: options.directory, folder: 'objects', key });
  const metadataPath = (key: string) =>
    `${toPath({ directory: options.directory, folder: 'metadata', key })}.json`;

  return {
    put: async (write) => {
      const file = objectPath(write.key);
      const metadata = metadataPath(write.key);
      const { body } = await prepareUpload(write.body);
      await mkdir(path.dirname(file), { recursive: true });
      await mkdir(path.dirname(metadata), { recursive: true });

      // Only publish complete uploads. A leading dot keeps temporary files outside the key space.
      await using upload = await mkdtempDisposable(path.join(path.dirname(file), '.upload-'));
      const data = path.join(upload.path, 'data');
      const info = path.join(upload.path, 'metadata');
      await writeFile(data, body);
      await writeFile(info, JSON.stringify({ contentType: write.contentType }));
      await rename(data, file);
      await rename(info, metadata);
    },

    get: async (key, range): Promise<StoredObject | undefined> => {
      const bounds = validateRange(range);
      const file = await open(objectPath(key), 'r').catch(() => null);
      if (!file) {
        return undefined;
      }

      try {
        const stat = await file.stat();
        if (!stat.isFile()) {
          await file.close();
          return undefined;
        }
        if (bounds && bounds.start >= stat.size) {
          throw new RangeError('Range starts beyond the last byte');
        }
        const metadata: unknown = await readFile(metadataPath(key), 'utf-8')
          .then((value) => JSON.parse(value) as unknown)
          .catch(() => null);

        return {
          body: readBody(file.createReadStream(bounds)),
          contentType: readContentType(metadata),
          size: bounds ? Math.min(stat.size - 1, bounds.end) - bounds.start + 1 : stat.size,
        };
      } catch (error) {
        await file.close();
        throw error;
      }
    },

    remove: async (key) => {
      await rm(objectPath(key), { force: true });
      await rm(metadataPath(key), { force: true });
    },
  };
};
