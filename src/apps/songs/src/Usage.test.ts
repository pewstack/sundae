import { describe, expect, it } from 'vitest';
import type { UsageEdit, UsageEntry } from './contracts';
import { usageCsv } from './Usage';
import { songsChangeSchema, songsQuerySchema, usageQuerySchema } from './validations';

const edit: UsageEdit = {
  id: crypto.randomUUID(),
  revisionId: crypto.randomUUID(),
  version: 1,
  date: '2024-02-29',
  key: 'G',
  printed: 10,
  projected: 0,
  recorded: 2,
  translated: 1,
  source: '  =1+1',
  credits: 'Line one\nLine two',
  ccli: '00222',
};

const entry: UsageEntry = {
  ...edit,
  songId: crypto.randomUUID(),
  arrangementId: crypto.randomUUID(),
  arrangement: 'Choir',
  revision: 3,
  title: 'Light, "dawn"',
  writer: 'Jo',
  artist: 'Été',
};

describe(usageCsv, () => {
  it('quotes multiline credits and protects formula-like cells in a spreadsheet', () => {
    const csv = usageCsv([entry]);

    expect(csv).toContain('date,title,arrangement,revision,key,writer,artist,ccli');
    expect(csv).toContain('"Light, ""dawn""","Choir","3","G","Jo","Été","00222"');
    expect(csv).toContain('"Line one\nLine two","\'  =1+1","10","0","2","1"');
    expect(csv.endsWith(`"${entry.id}"\r\n`)).toBeTruthy();
  });
});

describe('Usage validation', () => {
  it('accepts a performance with no category counts', () => {
    expect(
      songsChangeSchema.safeParse({
        type: 'usage',
        entry: { ...edit, printed: 0, recorded: 0, translated: 0 },
      }).success,
    ).toBeTruthy();
  });

  it.each([
    { date: '2023-02-29' },
    { date: '9999-01-01' },
    { printed: -1 },
    { translated: 0.1 },
    { projected: 1_000_001 },
    { key: 'Q' },
    { ccli: 'bad' },
    { revisionId: 'other' },
    { churchId: 'south' },
  ])('rejects invalid usage fields in case %#', (fields) => {
    expect(
      songsChangeSchema.safeParse({ type: 'usage', entry: { ...edit, ...fields } }).success,
    ).toBeFalsy();
  });

  it('rejects inverted dates, inverted tempo and contradictory rotation criteria', () => {
    const inverted = { from: '2025-01-01', to: '2024-01-01' };

    expect(usageQuerySchema.safeParse(inverted).success).toBeFalsy();

    for (const criteria of [
      inverted,
      { minTempo: 120, maxTempo: 90 },
      { from: '2024-01-01', never: true },
    ]) {
      expect(
        songsQuerySchema.safeParse({
          section: 'library',
          filters: { tab: 'all_songs', page: 0, descending: false, criteria },
        }).success,
      ).toBeFalsy();
    }
  });
});
