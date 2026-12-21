export type CalendarEvent = {
  uid: string;
  sequence: number;
  stamp: Date;
  start: number;
  minutes: number;
  kind: 'service' | 'rehearsal';
  positions: string[];
  venue: string;
};

function utc(date: Date) {
  return `${date.toISOString().replaceAll(/[-:]/gu, '').slice(0, 15)}Z`;
}

function escapeText(value: string) {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(/\r\n|\r|\n/gu, '\\n')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,');
}

// RFC 5545 counts octets, including the space on a continuation line.
function fold(line: string) {
  let length = 0;
  let output = '';
  const encoder = new TextEncoder();
  for (const point of line) {
    const bytes = encoder.encode(point).length;
    if (length + bytes > 75) {
      output += '\r\n ';
      length = 1;
    }
    output += point;
    length += bytes;
  }
  return output;
}

export function calendarText(
  events: CalendarEvent[],
  labels: Record<CalendarEvent['kind'], string>,
) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sundae//Planner//EN',
    ...events.flatMap((event) => [
      'BEGIN:VEVENT',
      `UID:${event.uid}@planner.sundae`,
      `SEQUENCE:${event.sequence}`,
      `DTSTAMP:${utc(event.stamp)}`,
      `DTSTART:${utc(new Date(event.start))}`,
      `DTEND:${utc(new Date(event.start + event.minutes * 60_000))}`,
      'CLASS:PRIVATE',
      `SUMMARY:${escapeText([labels[event.kind], ...event.positions].join(' · '))}`,
      `LOCATION:${escapeText(event.venue)}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
