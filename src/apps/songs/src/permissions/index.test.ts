import { describe, expect, it } from 'vitest';
import { songsGrants } from './index';

describe(songsGrants, () => {
  it('requires library read access even for a rehearsal leader', () => {
    expect(
      songsGrants({ 'songs.library': ['write'], 'songs.collections': ['read', 'write'] }),
    ).toBeNull();
  });

  it('keeps chart editing independent of access to shared collections', () => {
    expect(songsGrants({ 'songs.library': ['read', 'write'] })).toStrictEqual({
      canEditLibrary: true,
      sharedCollections: 'none',
    });
    expect(
      songsGrants({ 'songs.library': ['read'], 'songs.collections': ['read', 'write'] }),
    ).toStrictEqual({
      canEditLibrary: false,
      sharedCollections: 'write',
    });
  });

  it('requires collection read access to use a collection write grant', () => {
    expect(
      songsGrants({ 'songs.library': ['read'], 'songs.collections': ['write'] }),
    ).toStrictEqual({
      canEditLibrary: false,
      sharedCollections: 'none',
    });
  });
});
