import { describe, expect, it } from 'vitest';
import {
  passageKey,
  practiceMeter,
  recordingTime,
  stalePassageKeys,
  validPassage,
} from './Practice';

describe(passageKey, () => {
  it('isolates the same recording by account and church', () => {
    const scope = { userId: 'player', organizationId: 'org', churchId: 'church' };
    const key = passageKey(scope, 'take');

    expect(passageKey({ ...scope, userId: 'another' }, 'take')).not.toBe(key);
    expect(passageKey({ ...scope, churchId: 'another' }, 'take')).not.toBe(key);
    expect(passageKey(scope, 'another')).not.toBe(key);
  });
});

describe(stalePassageKeys, () => {
  const scope = { userId: 'player', organizationId: 'org', churchId: 'church' };
  const entries = new Map([
    [passageKey(scope, 'newest'), JSON.stringify({ start: 1, end: 2, savedAt: 300 })],
    [passageKey(scope, 'older'), JSON.stringify({ start: 1, end: 2, savedAt: 100 })],
    [passageKey(scope, 'undated'), JSON.stringify({ start: 1, end: 2 })],
    ['sundae.songs.recovery.player.church', 'draft'],
  ]);
  const options = {
    keys: [...entries.keys()],
    read: (key: string) => entries.get(key) ?? null,
  };

  it('keeps everything while the musician stays under the limit', () => {
    expect(stalePassageKeys({ ...options, limit: 3 })).toStrictEqual([]);
  });

  it('drops the undated and oldest points first and never another record', () => {
    expect(stalePassageKeys({ ...options, limit: 2 })).toStrictEqual([
      passageKey(scope, 'undated'),
    ]);
    expect(stalePassageKeys({ ...options, limit: 1 })).toStrictEqual([
      passageKey(scope, 'undated'),
      passageKey(scope, 'older'),
    ]);
  });
});

describe(validPassage, () => {
  it('accepts a quarter second at either edge of the recording', () => {
    expect(validPassage({ start: 0, end: 0.25 }, 8)).toBeTruthy();
    expect(validPassage({ start: 7.75, end: 8 }, 8)).toBeTruthy();
  });

  it('rejects missing, reversed, short and out-of-bounds points', () => {
    for (const points of [
      null,
      { start: '0', end: 1 },
      { start: 0 },
      { start: 4, end: 3 },
      { start: 1, end: 1.1 },
      { start: -1, end: 2 },
      { start: 1, end: 9 },
      { start: Number.NaN, end: 1 },
    ]) {
      expect(validPassage(points, 8)).toBeFalsy();
    }
  });
});

describe(recordingTime, () => {
  it('rounds across a minute boundary', () => {
    expect(recordingTime(59.98)).toBe('1:00.0');
    expect(recordingTime(62.1)).toBe('1:02.1');
  });
});

describe(practiceMeter, () => {
  it('reads simple, compound and irregular meters', () => {
    expect(practiceMeter('3/4')).toStrictEqual({ beats: 3, meter: '3/4' });
    expect(practiceMeter(' 6 / 8 ')).toStrictEqual({ beats: 6, meter: '6/8' });
    expect(practiceMeter('11/16').beats).toBe(11);
  });

  it.each(['', 'free', '0/4', '4/0', '99/8', '3/4 + 2/4'])(
    'falls back to four for “%s”',
    (value) => {
      expect(practiceMeter(value)).toStrictEqual({ beats: 4, meter: '4/4' });
    },
  );
});
