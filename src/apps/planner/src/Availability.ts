import type { Block, Warnings } from './contracts';
import { dateAtOffset, dayOffset } from './Schedule';

type Interval = { start: number; end: number };
const minute = 60_000;

export function localClock(timezone: string) {
  const format = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return (instant: number) => format.format(instant).replace(' ', 'T');
}

function inRange(block: Block, date: string) {
  if (date < block.from || (block.through && date > block.through)) {
    return false;
  }
  return (
    block.repeat === 'daily' ||
    dayOffset(block.from, date) % (block.repeat === 'weekly' ? 7 : 14) === 0
  );
}

function touches(block: Block, span: Interval) {
  const first = new Date(span.start).toISOString().slice(0, 10);
  const last = new Date(span.end - 1).toISOString().slice(0, 10);
  const start = block.hours?.start ?? '00:00';
  const end = block.hours?.end ?? '00:00';
  const overnight = start >= end;
  for (let offset = overnight ? -1 : 0; offset <= dayOffset(first, last); offset += 1) {
    const date = dateAtOffset(first, offset);
    if (!inRange(block, date)) {
      continue;
    }
    const until = overnight ? dateAtOffset(date, 1) : date;
    if (Date.parse(`${date}T${start}Z`) < span.end && Date.parse(`${until}T${end}Z`) > span.start) {
      return true;
    }
  }
  return false;
}

// Split at an offset transition before comparing wall clocks. Both occurrences
// of a repeated hour count and no instant can match a skipped hour.
function wallSpans(interval: Interval, clock: ReturnType<typeof localClock>) {
  const offset = (at: number) => Date.parse(`${clock(at)}Z`) - at;
  const { start, end } = interval;
  const before = offset(start);
  const after = offset(end - minute);
  if (before === after) {
    return [{ start: start + before, end: end + before }];
  }
  let low = start;
  let high = end - minute;
  while (high - low > minute) {
    const mid = low + Math.floor((high - low) / minute / 2) * minute;
    if (offset(mid) === before) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return [
    { start: start + before, end: high + before },
    { start: high + after, end: end + after },
  ];
}

export function blocked(blocks: Block[], intervals: Interval[]) {
  for (const [zone, rules] of Map.groupBy(blocks, (block) => block.timezone)) {
    const clock = localClock(zone);
    if (
      intervals.some((slot) =>
        wallSpans(slot, clock).some((span) => rules.some((rule) => touches(rule, span))),
      )
    ) {
      return true;
    }
  }
  return false;
}

export type Proposal = {
  userId: string;
  planId: string;
  teamId?: string | null;
  timezone: string;
  intervals: (Interval & { sharedSlotId: string | null })[];
};

export function services(duty: Proposal) {
  const clock = localClock(duty.timezone);
  return duty.intervals.flatMap((slot) => {
    if (slot.sharedSlotId !== null) {
      return [];
    }
    const local = clock(slot.start);
    return [
      {
        userId: duty.userId,
        planId: duty.planId,
        teamId: duty.teamId,
        start: slot.start,
        date: local.slice(0, 10),
        time: local.slice(11),
      },
    ];
  });
}

export function sameWarnings(left: Warnings, right: Warnings) {
  return (
    left.overlap === right.overlap &&
    left.unavailable === right.unavailable &&
    (left.preferences ?? []).join(',') === (right.preferences ?? []).join(',')
  );
}

export function hasWarnings(row: Warnings) {
  return row.overlap || row.unavailable || Boolean(row.preferences?.length);
}
