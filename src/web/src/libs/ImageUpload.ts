import { createHash } from 'node:crypto';

/** An image accepted from a browser, named after what it contains. */
export type UploadedImage = { bytes: Uint8Array; contentType: string; name: string };

const startsWith = (bytes: Uint8Array, offset: number, signature: number[]) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

// What the bytes themselves say they are. The media type a browser declares is
// ignored: only these signatures decide what gets stored, so a renamed file
// cannot be served back as something a browser will execute.
const formats = [
  {
    contentType: 'image/webp',
    extension: 'webp',
    // "RIFF" ... "WEBP"
    matches: (bytes: Uint8Array) =>
      startsWith(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
      startsWith(bytes, 8, [0x57, 0x45, 0x42, 0x50]),
  },
  {
    contentType: 'image/png',
    extension: 'png',
    matches: (bytes: Uint8Array) =>
      startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    contentType: 'image/jpeg',
    extension: 'jpg',
    matches: (bytes: Uint8Array) => startsWith(bytes, 0, [0xff, 0xd8, 0xff]),
  },
];

/**
 * Reads an image a browser encoded into a data URL.
 *
 * The file is named after a digest of its contents, so saving the same picture
 * twice reuses one object and a new one never lands on the key the old one
 * held — which is what lets the browser cache it indefinitely.
 * @param value - The data URL to read.
 * @param options - Limits to enforce.
 * @param options.maxBytes - Largest image to accept, before decoding.
 * @returns The image, or `undefined` when it is too large or is not a picture.
 */
export const readImageDataUrl = (
  value: string,
  options: { maxBytes: number },
): UploadedImage | undefined => {
  const separator = ';base64,';
  const start = value.indexOf(separator);
  if (!value.startsWith('data:') || start === -1) {
    return undefined;
  }

  const encoded = value.slice(start + separator.length);
  // Base64 carries three bytes in every four characters: refuse the oversized
  // ones before spending memory on decoding them.
  if (encoded.length / 4 > options.maxBytes / 3) {
    return undefined;
  }

  const bytes = new Uint8Array(Buffer.from(encoded, 'base64'));
  const format = formats.find((candidate) => candidate.matches(bytes));
  if (!format || bytes.byteLength === 0 || bytes.byteLength > options.maxBytes) {
    return undefined;
  }

  const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 32);

  return {
    bytes,
    contentType: format.contentType,
    name: `${digest}.${format.extension}`,
  };
};
