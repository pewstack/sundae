import { describe, expect, it } from 'vitest';
import type { Song } from './contracts';
import {
  editSource,
  finishedEdit,
  importChart,
  newEdit,
  recoverEdit,
  reverseChartEdit,
} from './Editing';

const base = newEdit({ defaultName: 'Acoustic' });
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
  it('keeps edits on the same record and assigns fresh identities to new arrangements and songs', () => {
    const options = { song, defaultName: 'Acoustic' };
    const separate = newEdit({ ...options, addArrangement: true });
    expect(separate).toMatchObject({
      version: 3,
      songId: song.songId,
      arrangement: '',
      chart: song.chart,
    });
    expect(separate.id).not.toBe(song.id);
    expect(newEdit(options)).toMatchObject({ version: 3, id: song.id, songId: song.songId });
    expect(base.id).not.toBe(base.songId);
  });

  it('opens a sibling arrangement with current shared details in the original source', () => {
    const chart = '{t: Last year}\n{composer: Jo}\n{lyricist: Anne}\n{key: G}\n[G]Hello\n{key: A}';
    const edit = newEdit({ song: { ...song, chart, writer: 'Sam' }, defaultName: 'Acoustic' });
    expect(edit.chart).toBe('{t: Dawn}\n{composer: Sam}\n{key: G}\n[G]Hello\n{key: A}');
  });
});

describe(reverseChartEdit, () => {
  it('undoes and redoes imported details without replacing unrelated later edits', () => {
    const original = { ...base, chart: '[G]Hello\r\n[G]World', title: 'Dawn' };
    const chart = '{key: D}\n{tempo: 132}\n{time: 3/4}\n{subtitle: Choir}\n{artist: Sam}\n[D]Rise';
    const imported = importChart(original, chart);
    const undo = reverseChartEdit(original, imported);
    const changed = { ...imported, title: 'Daybreak', writer: 'Jo' };
    const redo = reverseChartEdit(changed, undo);
    const restored = { ...changed, ...undo };
    expect(restored).toStrictEqual({ ...original, title: 'Daybreak', writer: 'Jo' });
    expect({ ...restored, ...redo }).toStrictEqual(changed);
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
  it('restores an unfinished draft with only chart headers', () => {
    const draft = { ...base, title: '', arrangement: '', chart: '{key: D}' };
    expect(recoverEdit(JSON.stringify(draft), base)).toStrictEqual(draft);
  });

  it('retains the original version of interrupted work even when a newer edit exists', () => {
    const options = { defaultName: 'Acoustic' };
    const edit = { ...newEdit({ ...options, song }), chart: 'New text', tempo: '' };
    const current = newEdit({ ...options, song: { ...song, version: 4 } });
    expect(recoverEdit(JSON.stringify(edit), current)).toStrictEqual(edit);
    expect(
      recoverEdit(JSON.stringify({ ...edit, id: crypto.randomUUID() }), current),
    ).toBeUndefined();
    expect(recoverEdit('null', current)).toBeUndefined();
  });
});
