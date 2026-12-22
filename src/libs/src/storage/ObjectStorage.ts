/** An object read back out of storage, with whatever metadata the backend kept beside it */
export type StoredObject = {
  body: ReadableStream<Uint8Array>;
  contentType?: string;
  size?: number;
};

/**
 * Object storage the deployment provides. Nothing here names a backend, so an
 * S3 gateway, a cloud bucket or a future local driver all satisfy it and a
 * deployment swaps one for another without an app noticing.
 */
export type ObjectStorage = {
  /** Writes an object, replacing whatever the key held before. */
  put: (options: {
    key: string;
    body: Uint8Array | string;
    contentType?: string;
    cacheControl?: string;
  }) => Promise<void>;
  /** Reads an object, or resolves `undefined` when the key holds nothing. */
  get: (key: string) => Promise<StoredObject | undefined>;
  /** Deletes an object; deleting a key that holds nothing is not an error. */
  remove: (key: string) => Promise<void>;
  /**
   * Mints a temporary URL a browser can read from or write to directly.
   * Absent on a backend the browser cannot reach, such as a local directory.
   */
  signedUrl?: (options: {
    key: string;
    method: 'get' | 'put';
    expiresInSeconds?: number;
  }) => Promise<string>;
};

/** Storage that can hand a browser a direct URL, so callers need not check first. */
export type SignedObjectStorage = ObjectStorage & Required<Pick<ObjectStorage, 'signedUrl'>>;
