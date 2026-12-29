import { describe, expect, it } from 'vitest';
import { exportChordPro } from './ChartFile';
import type { Song } from './contracts';
import {
  editSource,
  finishedEdit,
  importChart,
  newEdit,
  recoverEdit,
  reverseChartEdit,
} from './Editing';
import { maxCcliLength, maxDetailLength } from './Limits';
import { songEditSchema } from './validations';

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
  it('keeps inherited song details when replacing a copied arrangement chart', () => {
    const chart = [
      '{title: Matin}',
      '{language: Français}',
      '{artist: La chorale}',
      '{composer: Jo Reed}',
      '{copyright: Jo 2026}',
      '{source: Hymnal}',
      '[D]Lumière',
    ].join('\n');
    const imported = finishedEdit(importChart({ ...base, key: 'D' }, chart));
    const initial = newEdit({
      song: { ...song, ...imported, version: song.version },
      addArrangement: true,
      defaultName: 'Acoustic',
    });
    const edit = { ...initial, arrangement: 'Choir' };

    expect(recoverEdit(JSON.stringify(edit), initial)).toStrictEqual(edit);

    const change = editSource(edit, '[D]Soleil');
    const updated = { ...edit, ...change };

    expect(finishedEdit(updated)).toStrictEqual({
      ...imported,
      id: initial.id,
      version: song.version,
      arrangement: 'Choir',
      chart: '[D]Soleil',
    });
    expect({ ...updated, ...reverseChartEdit(edit, change) }).toStrictEqual(edit);
  });

  it('clears source credits in revisions and credits added after copying a chart', () => {
    const original = { ...song, writer: 'Jo', chart: '{composer: Jo}\n[G]Sing' };
    const options = { song: original, defaultName: 'Acoustic' };
    const revision = newEdit(options);

    expect(editSource(revision, '[G]Sing')).toStrictEqual({ chart: '[G]Sing', writer: '' });

    const copy = newEdit({ ...options, addArrangement: true });
    const change = editSource(copy, '{copyright: New license}\n{composer: Jo}\n[G]Sing');
    const draft = { ...copy, ...change };

    expect(editSource(draft, '[G]Sing')).toStrictEqual({ chart: '[G]Sing', credits: '' });
  });

  it('removes deleted writer and copyright headers from the saved song and export until undo', () => {
    const chart = '{title: Morning}\n{composer: Sam}\n{copyright: Old license}\n[G]Light';
    const edit = importChart(base, chart);
    const change = editSource(edit, '{title: Morning}\n[G]Light');
    const updated = { ...edit, ...change };
    const saved = finishedEdit(updated);

    expect(saved).toMatchObject({ title: 'Morning', writer: '', credits: '' });

    const exported = exportChordPro(saved);

    expect(exported).not.toContain('{composer:');
    expect(exported).not.toContain('{copyright:');
    expect({ ...updated, ...reverseChartEdit(edit, change) }).toStrictEqual(edit);
  });

  it('keeps manual details and required fields when their headers disappear', () => {
    const chart = '{t: Dawn}\n{st: Choir}\n{artist: Jo}\n{key: D}\n{tempo: 96}\n[D]Rise';
    const edit = importChart({ ...base, artist: 'Band' }, chart);
    const updated = finishedEdit({ ...edit, ...editSource(edit, '[D]Rise') });

    expect(updated).toMatchObject({
      title: 'Dawn',
      arrangement: 'Choir',
      artist: 'Band',
      key: 'D',
      tempo: 96,
      meter: '4/4',
    });
    expect(exportChordPro(updated)).toContain('{artist: Band}');
  });

  it('keeps the remaining writer until the last writer directive disappears', () => {
    const edit = importChart(base, '{composer: Jo}\n{lyricist: Anne}\n[G]Sing');
    const remaining = { ...edit, ...editSource(edit, '{lyricist: Anne}\n[G]Sing') };

    expect(remaining.writer).toBe('Anne');
    expect(exportChordPro(finishedEdit(remaining))).toContain('{lyricist: Anne}');
    expect(editSource(remaining, '[G]Sing')).toStrictEqual({ chart: '[G]Sing', writer: '' });
  });

  it('distinguishes oversized replacements from deleted headers', () => {
    const edit = importChart(base, '{composer: Jo}\n{source: Book}\n[G]Sing');
    const chart = `{composer: Jo}\n{lyricist: ${'a'.repeat(maxDetailLength)}}\n[G]Sing`;
    const updated = finishedEdit({ ...edit, ...editSource(edit, chart) });

    expect(updated).toMatchObject({ writer: 'Jo', source: '' });
    expect(exportChordPro(updated)).toContain(chart);
  });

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

  it('restores an unfinished CCLI number but requires digits to publish', () => {
    const draft = { ...base, title: 'Dawn', chart: '[G]Hello', ccli: '123-45' };

    expect(recoverEdit(JSON.stringify(draft), base)).toStrictEqual(draft);
    expect(songEditSchema.safeParse(finishedEdit(draft)).success).toBeFalsy();
    expect(
      songEditSchema.safeParse(finishedEdit({ ...draft, ccli: '12345' })).success,
    ).toBeTruthy();
  });

  it('restores older drafts without a CCLI field', () => {
    const { ccli: _ccli, ...draft } = base;

    expect(recoverEdit(JSON.stringify(draft), base)).toStrictEqual(draft);
  });

  it('rejects drafts with an oversized CCLI number', () => {
    const draft = { ...base, ccli: '1'.repeat(maxCcliLength + 1) };

    expect(recoverEdit(JSON.stringify(draft), base)).toBeUndefined();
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
