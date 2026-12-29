import { describe, expect, it } from 'vitest';
import { dateAtOffset, dayOffset, localDate } from './Schedule';

describe(dateAtOffset, () => {
  it('moves rehearsals by calendar days across a clock change and a leap day', () => {
    const offset = dayOffset('2030-03-03', '2030-02-27');

    expect(offset).toBe(-4);
    expect(dateAtOffset('2030-03-10', offset)).toBe('2030-03-06');
    expect(dateAtOffset('2028-03-01', -1)).toBe('2028-02-29');
    expect(dateAtOffset('2031-01-01', -1)).toBe('2030-12-31');
  });
});

describe(localDate, () => {
  it('uses the church calendar on either side of midnight', () => {
    const instant = new Date('2030-03-10T02:00:00Z');

    expect(localDate('America/New_York', instant)).toBe('2030-03-09');
    expect(localDate('Europe/Stockholm', instant)).toBe('2030-03-10');
  });
});
