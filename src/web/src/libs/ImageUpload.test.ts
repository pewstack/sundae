import { describe, expect, it } from 'vitest';
import { readImageDataUrl } from './ImageUpload';

const dataUrl = (type: string, bytes: number[]) =>
  `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;

// "RIFF" + a four byte length + "WEBP"
const webp = [0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const jpeg = [0xff, 0xd8, 0xff, 0xe0];

describe(readImageDataUrl, () => {
  it('names a WebP after a digest of its contents', () => {
    const image = readImageDataUrl(dataUrl('image/webp', webp), { maxBytes: 1024 });

    expect(image?.contentType).toBe('image/webp');
    expect(image?.name).toMatch(/^[a-f0-9]{32}\.webp$/u);
  });

  it('gives the same picture the same name twice', () => {
    const options = { maxBytes: 1024 };

    expect(readImageDataUrl(dataUrl('image/webp', webp), options)?.name).toBe(
      readImageDataUrl(dataUrl('image/webp', webp), options)?.name,
    );
  });

  it('accepts a PNG and a JPEG', () => {
    expect(readImageDataUrl(dataUrl('image/png', png), { maxBytes: 1024 })?.name).toMatch(
      /\.png$/u,
    );
    expect(readImageDataUrl(dataUrl('image/jpeg', jpeg), { maxBytes: 1024 })?.name).toMatch(
      /\.jpg$/u,
    );
  });

  it('believes the bytes rather than the declared type', () => {
    const script = [...Buffer.from('<script>alert(1)</script>')];

    expect(readImageDataUrl(dataUrl('image/png', script), { maxBytes: 1024 })).toBeUndefined();
  });

  it('refuses an image past the limit', () => {
    const large = [...webp, ...Array.from<number>({ length: 2048 }).fill(0)];

    expect(readImageDataUrl(dataUrl('image/webp', large), { maxBytes: 64 })).toBeUndefined();
  });

  it('refuses something that is not a data URL at all', () => {
    expect(readImageDataUrl('https://example.org/logo.png', { maxBytes: 1024 })).toBeUndefined();
    expect(readImageDataUrl('', { maxBytes: 1024 })).toBeUndefined();
  });
});
