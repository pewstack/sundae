import { describe, expect, it } from 'vitest';
import { calendarText } from './Calendar';

describe(calendarText, () => {
  const text = calendarText(
    [
      {
        uid: 'stable',
        sequence: 7,
        stamp: new Date('2031-02-01T01:00Z'),
        start: Date.parse('2031-03-09T06:45Z'),
        minutes: 60,
        kind: 'rehearsal',
        positions: ['Chœur 🎵'.repeat(16)],
        venue: 'A;B,C\\D\r\nBEGIN:VEVENT\nEND:VCALENDAR',
      },
    ],
    { rehearsal: 'Répétition', service: 'Culte' },
  );
  const unfolded = text.replaceAll('\r\n ', '');

  it('folds UTF-8 lines by octet and preserves complete characters', () => {
    expect(
      text.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75),
    ).toBeTruthy();
    expect(unfolded).toContain('Chœur 🎵'.repeat(16));
    expect(text.endsWith('END:VCALENDAR\r\n')).toBeTruthy();
  });

  it('escapes separators and prevents line injection', () => {
    expect(unfolded).toContain('LOCATION:A\\;B\\,C\\\\D\\nBEGIN:VEVENT\\nEND:VCALENDAR');
    expect(unfolded.split('\r\nBEGIN:VEVENT')).toHaveLength(2);
  });

  it('keeps elapsed time and a revision sequence through a clock change', () => {
    expect(unfolded).toContain('UID:stable@planner.sundae\r\nSEQUENCE:7\r\n');
    expect(unfolded).toContain('DTSTART:20310309T064500Z\r\nDTEND:20310309T074500Z');
  });
});
