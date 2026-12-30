/** An object read back out of storage, with whatever metadata the backend kept beside it */
export type StoredObject = {
  body: ReadableStream<Uint8Array>;
  contentType?: string;
  /** Byte count of the returned body, including for a partial read. */
  size?: number;
};

type StreamUpload = { chunks: AsyncIterable<Uint8Array>; size: number };
type UploadBody = Uint8Array | string | StreamUpload;
export type ByteRange = { start: number; end: number };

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
  /** Writes an object, replacing whatever the key held before. Streams declare their byte count. */
  put: (options: {
    key: string;
    body: UploadBody;
    contentType?: string;
    cacheControl?: string;
  }) => Promise<void>;
  /**
   * Reads the whole object or an inclusive byte range, stopping at the end of the object.
   * Resolves `undefined` for a missing key. Invalid ranges and starts past the last byte
   * reject with `RangeError`.
   */
  get: (key: string, range?: ByteRange) => Promise<StoredObject | undefined>;
  /** Deletes an object; deleting a key that holds nothing is not an error. */
  remove: (key: string) => Promise<void>;
};

export const validateRange = (range?: ByteRange): ByteRange | undefined => {
  if (!range) {
    return undefined;
  }
  const { start, end } = range;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start) {
    throw new RangeError('Invalid byte range');
  }
  return { start, end };
};

async function* checkedChunks(upload: StreamUpload) {
  let remaining = upload.size;
  let last: Uint8Array | undefined;
  for await (const chunk of upload.chunks) {
    remaining -= chunk.byteLength;
    if (remaining < 0) {
      throw new RangeError('Upload exceeds its declared size');
    }
    if (remaining > 0) {
      yield chunk;
    } else if (chunk.byteLength) {
      // S3 can commit as soon as Content-Length bytes arrive. Wait for a clean EOF.
      // Copy now: the producer may reuse this buffer before we yield it below.
      last = Uint8Array.from(chunk);
    }
  }
  if (remaining > 0) {
    throw new RangeError('Upload ended before its declared size');
  }
  if (last) {
    yield last;
  }
}

export const prepareUpload = async (body: UploadBody) => {
  if (typeof body !== 'object' || !('chunks' in body)) {
    return { body };
  }
  if (!Number.isSafeInteger(body.size) || body.size < 0) {
    throw new RangeError('Invalid upload size');
  }
  const chunks = checkedChunks(body);
  if (body.size === 0) {
    await chunks.next();
    return { body: new Uint8Array() };
  }
  return { body: chunks, size: body.size };
};
