import type { DownloadScope } from './contracts';

export type Passage = { start: number; end: number };

export function passageKey(scope: DownloadScope, recording: string) {
  return `sundae.songs.loop.${JSON.stringify([scope.userId, scope.organizationId, scope.churchId, recording])}`;
}

export function validPassage(points: unknown, duration: number): points is Passage {
  if (!points || typeof points !== 'object' || !('start' in points) || !('end' in points)) {
    return false;
  }
  const { start, end } = points;
  return (
    typeof start === 'number' &&
    typeof end === 'number' &&
    start >= 0 &&
    end <= duration &&
    end - start >= 0.25
  );
}

export function recordingTime(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
}

// Meter is a free-text chart field. Count one pulse per written beat.
export function practiceMeter(value: string) {
  const match = /^(\d{1,2})\s*\/\s*(1|2|4|8|16|32)$/u.exec(value.trim());
  const beats = Number(match?.[1]);
  if (!match || beats < 1 || beats > 32) {
    return { beats: 4, meter: '4/4' };
  }
  return { beats, meter: `${beats}/${match[2]}` };
}
