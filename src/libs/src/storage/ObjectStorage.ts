/** An object read back out of storage, with whatever metadata the backend kept beside it */
export type StoredObject = {
  body: ReadableStream<Uint8Array>;
  contentType?: string;
  size?: number;
};

/**
 * Object storage the deployment provides. Nothing here names a backend, so an
 * S3 gateway, a cloud bucket or a local directory all satisfy it and a
 * deployment swaps one for another without an app noticing.
 *
 * There is deliberately no way to mint a direct URL. A browser reaches every
 * object through the application, which checks the reader against the key on
 * each request; a signed link would instead hand out access that outlives the
 * session it came from, and a self-hosted store is not on the public network
 * for a browser to follow one to.
 */
export type ObjectStorage = {
  /** Writes an object, replacing whatever the key held before. */
  put: (options: {
    key: string;
    body: Uint8Array | string | { chunks: AsyncIterable<Uint8Array>; size: number };
    contentType?: string;
    cacheControl?: string;
  }) => Promise<void>;
  /** Reads an object, or resolves `undefined` when the key holds nothing. */
  get: (key: string, range?: { start: number; end: number }) => Promise<StoredObject | undefined>;
  /** Deletes an object; deleting a key that holds nothing is not an error. */
  remove: (key: string) => Promise<void>;
};
