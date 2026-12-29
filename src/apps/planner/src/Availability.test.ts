import { describe, expect, it } from 'vitest';
import { blocked } from './Availability';
import type { Block } from './contracts';
import { scheduleChangeSchema } from './validations';

const block: Block = {
  id: crypto.randomUUID(),
  timezone: 'America/New_York',
  from: '2026-03-01',
  through: null,
  repeat: 'weekly',
  hours: { start: '01:30', end: '02:30' },
};

function interval(start: string, minutes = 30) {
  return { start: Date.parse(start), end: Date.parse(start) + minutes * 60_000 };
}

describe(blocked, () => {
  it('matches either occurrence of a repeated local time and leaves the intervening minutes free', () => {
    const rules = [{ ...block, hours: { start: '01:30', end: '01:45' } }];

    expect(blocked(rules, [interval('2026-11-01T05:30Z')])).toBeTruthy();
    expect(blocked(rules, [interval('2026-11-01T06:30Z')])).toBeTruthy();
    expect(blocked(rules, [interval('2026-11-01T05:45Z', 45)])).toBeFalsy();
    expect(blocked(rules, [interval('2026-11-01T05:45Z', 46)])).toBeTruthy();
  });

  it('skips missing wall time and retains weekly local hours after spring forward', () => {
    const gap = { ...block, hours: { start: '02:00', end: '03:00' } };

    expect(blocked([gap], [interval('2026-03-08T06:30Z', 90)])).toBeFalsy();
    expect(blocked([gap], [interval('2026-03-15T06:30Z')])).toBeTruthy();
    expect(blocked([block], [interval('2026-03-08T06:29Z', 2)])).toBeTruthy();
    expect(blocked([block], [interval('2026-03-08T07:00Z')])).toBeFalsy();
  });

  it('includes the last overnight occurrence and excludes its end and skipped weeks', () => {
    const rule: Block = {
      ...block,
      through: '2026-03-15',
      repeat: 'fortnightly',
      hours: { start: '23:30', end: '01:00' },
    };

    expect(blocked([rule], [interval('2026-03-02T04:00Z')])).toBeFalsy();
    expect(blocked([rule], [interval('2026-03-09T04:30Z')])).toBeFalsy();
    expect(blocked([rule], [interval('2026-03-16T04:30Z')])).toBeTruthy();
    expect(blocked([rule], [interval('2026-03-16T05:00Z')])).toBeFalsy();
    expect(blocked([rule], [interval('2026-03-30T04:30Z')])).toBeFalsy();
  });

  it('respects a range in a different zone across a local midnight', () => {
    const rule: Block = {
      ...block,
      repeat: 'daily',
      through: '2026-03-03',
      hours: null,
      timezone: 'Asia/Kathmandu',
    };

    expect(blocked([rule], [interval('2026-02-28T17:45Z')])).toBeFalsy();
    expect(blocked([rule], [interval('2026-02-28T18:14Z')])).toBeTruthy();
    expect(blocked([rule], [interval('2026-03-03T18:15Z')])).toBeFalsy();
  });
});

describe('Availability changes', () => {
  const base = { type: 'settings', version: crypto.randomUUID() };

  it.each([
    { timezone: 'unknown' },
    { from: '2026-02-29' },
    { through: '2026-02-01' },
    { repeat: 'daily' },
    { hours: { start: '05:00', end: '05:00' } },
    { hours: { start: '10:00' } },
    { userId: 'other' },
  ])('rejects invalid blocks with %o', (fields) => {
    expect(
      scheduleChangeSchema.safeParse({
        ...base,
        edit: { kind: 'block', block: { ...block, ...fields } },
      }).success,
    ).toBeFalsy();
  });

  it.each([
    { monthly: -1 },
    { times: ['25:00'] },
    { weeks: [2, 2] },
    { weeks: [6] },
    { monthly: 32 },
  ])('rejects invalid preferences with %o', (fields) => {
    const preferences = { monthly: null, weeks: [], times: [], limits: [], ...fields };

    expect(
      scheduleChangeSchema.safeParse({ ...base, edit: { kind: 'preferences', preferences } })
        .success,
    ).toBeFalsy();
  });
});
