import { describe, expect, it } from 'vitest';
import type { Evidence } from './History';
import { summarizeHistory } from './History';
import { safeResource } from './Order';
import { localDate } from './Schedule';

const appearance: Evidence = {
  songId: 'light',
  title: 'Light',
  arrangement: 'Acoustic',
  arrangementId: 'original',
  revision: 1,
  time: '23:30',
  date: '2026-03-29',
  planId: 'sunday',
  serviceId: 'late',
  service: 'Evening',
  leader: 'Jo',
  key: 'G',
  evidence: 'scheduled',
  added: false,
  archived: false,
};

describe(summarizeHistory, () => {
  it('counts repeats and skipped slots separately from confirmed and upcoming music', () => {
    const result = summarizeHistory(
      [
        appearance,
        { ...appearance, evidence: 'skipped' },
        { ...appearance, evidence: 'performed' },
        { ...appearance, added: true, evidence: 'performed' },
        { ...appearance, date: '2026-04-05', evidence: 'upcoming' },
      ],
      '2026-03-29',
    );
    expect(result.songs[0]).toMatchObject({
      lastScheduled: '2026-03-29',
      lastPerformed: '2026-03-29',
      scheduled: 2,
      performed: 2,
      upcoming: 1,
      rotation: 'introduced',
    });
  });

  it('includes the first of ninety local dates through Sunday night in New York', () => {
    const through = localDate('America/New_York', new Date('2026-03-30T03:59:00Z'));
    const result = summarizeHistory(
      [
        { ...appearance, date: '2025-12-29', evidence: 'performed' },
        { ...appearance, date: '2025-12-30', evidence: 'performed' },
        appearance,
        { ...appearance, songId: 'other' },
      ],
      through,
    );
    expect(result).toMatchObject({ from: '2025-12-30', through: '2026-03-29' });
    expect(result.songs).toHaveLength(2);
    expect(result.songs[0]).toMatchObject({ performed: 1, scheduled: 1, rotation: undefined });
    expect(result.songs[1]?.lastPerformed).toBeUndefined();
    expect(result.songs[1]?.rotation).toBeUndefined();
  });

  it('keeps an archived performance out of rotation until another confirmed appearance', () => {
    const old = {
      ...appearance,
      archived: true,
      date: '2025-12-29',
      evidence: 'performed',
    } as const;
    const history = summarizeHistory([old, appearance], '2026-03-29');
    expect(history.songs[0]).toMatchObject({
      rotation: 'inactive',
      performed: 0,
      lastPerformed: old.date,
    });
  });

  it('leaves a confirmed service ahead of the church date out of both rotation categories', () => {
    const tomorrow = { ...appearance, date: '2026-03-30', evidence: 'performed' } as const;
    const result = summarizeHistory(
      [
        { ...tomorrow, songId: 'old', date: '2025-12-29' },
        { ...tomorrow, songId: 'old' },
        tomorrow,
      ],
      '2026-03-29',
    );
    expect(result.songs).toHaveLength(2);
    for (const song of result.songs) {
      expect(song.lastPerformed).toBe('2026-03-30');
      expect(song.performed).toBe(0);
      expect(song.rotation).toBeUndefined();
    }
  });
});

describe(safeResource, () => {
  it('accepts a secure external link with a query and fragment', () => {
    expect(safeResource('https://media.example.org/track?part=horn#solo')).toBeTruthy();
  });

  it.each([
    '//example.org/file',
    // oxlint-disable-next-line no-script-url -- Exercise rejection of executable links.
    'javascript:alert(1)',
    'data:text/html,test',
    'https://member:secret@example.org',
    'http://example.org',
    'https://example.org\n/path',
    'https://localhost/a',
    'https://127.0.0.1/a',
    'https://localhost./private',
    'https://@example.org/path',
    'https://example.org\\@other.org',
  ])('rejects unsafe resource %#', (value) => {
    expect(safeResource(value)).toBeFalsy();
  });
});
