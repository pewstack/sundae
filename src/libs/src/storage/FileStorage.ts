import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isObjectKeySegment } from './ObjectKey';
import type { ObjectStorage, StoredObject } from './ObjectStorage';

const toPath = (directory: string, folder: string, key: string) => {
  const segments = key.split('/');
  if (segments.length === 0 || !segments.every(isObjectKeySegment)) {
    throw new Error('Unsafe object key');
  }
  return path.join(directory, folder, ...segments);
};

const writeThrough = async (file: string, body: Uint8Array | string) => {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
};

const readContentType = (metadata: unknown) => {
  const value =
    typeof metadata === 'object' && metadata !== null && 'contentType' in metadata
      ? metadata.contentType
      : undefined;
  return typeof value === 'string' ? value : undefined;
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
 * @param options Driver settings.
 * @param options.directory Directory the objects are kept under.
 * @returns Storage over that directory.
 */
export const createFileStorage = (options: { directory: string }): ObjectStorage => {
  const objectPath = (key: string) => toPath(options.directory, 'objects', key);
  const metadataPath = (key: string) => `${toPath(options.directory, 'metadata', key)}.json`;

  return {
    put: async (write) => {
      await writeThrough(objectPath(write.key), write.body);
      await writeThrough(
        metadataPath(write.key),
        JSON.stringify({ contentType: write.contentType }),
      );
    },

    get: async (key): Promise<StoredObject | undefined> => {
      const bytes = await readFile(objectPath(key)).catch(() => null);
      if (!bytes) {
        return undefined;
      }

      const metadata: unknown = await readFile(metadataPath(key), 'utf-8')
        .then((value) => JSON.parse(value) as unknown)
        .catch(() => null);

      return {
        body: new ReadableStream<Uint8Array>({
          start: (controller) => {
            controller.enqueue(new Uint8Array(bytes));
            controller.close();
          },
        }),
        contentType: readContentType(metadata),
        size: bytes.byteLength,
      };
    },

    remove: async (key) => {
      await rm(objectPath(key), { force: true });
      await rm(metadataPath(key), { force: true });
    },
  };
};
