import { describe, expect, it } from 'vitest';
import type { Song } from './contracts';
import { editSource, finishedEdit, newEdit, recoverEdit } from './Editing';

const base = newEdit({ draft: false, defaultName: 'Acoustic' });
const song: Song = {
  ...finishedEdit(base),
  title: 'Dawn',
  chart: '[G]Hello',
  revision: 1,
  version: 3,
  revisionId: crypto.randomUUID(),
  publishedAt: '',
  publishedBy: '',
  archived: false,
};

describe(newEdit, () => {
  it('keeps edits on the same record and assigns fresh identities to new arrangements and drafts', () => {
    const options = { draft: false, song, defaultName: 'Acoustic' };
    const separate = newEdit({ ...options, addArrangement: true });
    expect(separate).toMatchObject({
      version: 3,
      songId: song.songId,
      arrangement: '',
      chart: song.chart,
    });
    expect(separate.id).not.toBe(song.id);
    expect(newEdit(options)).toMatchObject({ version: 3, id: song.id, songId: song.songId });
    const draft = newEdit({ draft: true, defaultName: 'Acoustic' });
    expect(draft.id).toBe(draft.songId);
  });
});

describe(editSource, () => {
  it('updates details from changed source directives and keeps unrelated form values', () => {
    const edit = { ...base, title: 'My title', chart: '{t: Dawn}\r\n{key: G}\r\n[G]Sing' };
    expect(editSource(edit, '{t: Dawn}\n{key: Eb}\n{tempo: 87}\n[Eb]Sing')).toStrictEqual({
      chart: '{t: Dawn}\r\n{key: Eb}\r\n{tempo: 87}\r\n[Eb]Sing',
      key: 'E♭',
      tempo: '87',
    });
  });
});

describe(recoverEdit, () => {
  it('retains the original version of interrupted work even when a newer edit exists', () => {
    const options = { draft: false, defaultName: 'Acoustic' };
    const edit = { ...newEdit({ ...options, song }), chart: 'New text', tempo: '' };
    const current = newEdit({ ...options, song: { ...song, version: 4 } });
    expect(recoverEdit(JSON.stringify(edit), current)).toStrictEqual(edit);
    expect(
      recoverEdit(JSON.stringify({ ...edit, id: crypto.randomUUID() }), current),
    ).toBeUndefined();
    expect(recoverEdit('null', current)).toBeUndefined();
  });
});
