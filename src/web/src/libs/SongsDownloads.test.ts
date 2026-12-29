import { describe, expect, it } from 'vitest';
import { workspacePath } from './SongsDownloads';

describe(workspacePath, () => {
  const collections = '/acme/north/songs/collections';

  it('names the same workspace in every locale', () => {
    expect(workspacePath(collections)).toBe(collections);
    expect(workspacePath(`/sv${collections}`)).toBe(collections);
    expect(workspacePath(`/ru${collections}`)).toBe(collections);
  });

  it('keeps an organization slug that is not a locale', () => {
    expect(workspacePath('/entre/north/songs/collections')).toBe('/entre/north/songs/collections');
  });

  it('keeps the root and a bare locale', () => {
    expect(workspacePath('/')).toBe('/');
    expect(workspacePath('/fr')).toBe('/');
  });
});
