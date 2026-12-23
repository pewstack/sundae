import { describe, expect, it } from 'vitest';
import { imageSource, toStorageKey } from './StoragePaths';

const key = 'org/org-1/logo/abc123.webp';
const dataUrl = 'data:image/webp;base64,UklGRg==';

describe(imageSource, () => {
  it('points a stored key at the route that serves it', () => {
    expect(imageSource(key)).toBe('/api/storage/org/org-1/logo/abc123.webp');
  });

  it('leaves a logo saved before storage existed alone', () => {
    expect(imageSource(dataUrl)).toBe(dataUrl);
  });

  it('reports no image rather than an empty source', () => {
    expect(imageSource(null)).toBeNull();
    expect(imageSource('')).toBeNull();
  });
});

describe(toStorageKey, () => {
  it('stores the key behind a served path', () => {
    expect(toStorageKey(imageSource(key))).toBe(key);
  });

  it('passes a newly chosen image through to be uploaded', () => {
    expect(toStorageKey(dataUrl)).toBe(dataUrl);
  });

  it('keeps a path that names no valid key as it is', () => {
    expect(toStorageKey('/api/storage/../secret')).toBe('/api/storage/../secret');
  });

  it('reports a removed logo as nothing', () => {
    expect(toStorageKey(null)).toBeNull();
  });
});
