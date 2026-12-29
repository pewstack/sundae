import type { DownloadScope } from './contracts';
import { maxSavedPassages } from './Limits';

export type Passage = { start: number; end: number };

const passagePrefix = 'sundae.songs.loop.';

export function passageKey(scope: DownloadScope, recording: string) {
  return `${passagePrefix}${JSON.stringify([scope.userId, scope.organizationId, scope.churchId, recording])}`;
}

function passageAge(read: (key: string) => string | null, key: string) {
  try {
    const saved: unknown = JSON.parse(read(key) ?? 'null');
    const savedAt = saved && typeof saved === 'object' && 'savedAt' in saved ? saved.savedAt : 0;
    return typeof savedAt === 'number' ? savedAt : 0;
  } catch {
    return 0;
  }
}

/**
 * Names the loop points to drop once a musician has saved too many.
 *
 * Points saved before this limit existed carry no date and go first.
 * @param options - Where to look.
 * @param options.keys - Every key the browser holds, loop points or not.
 * @param options.read - Reads one key back.
 * @param options.limit - How many points to keep.
 * @returns The keys to remove, oldest first.
 */
export function stalePassageKeys(options: {
  keys: string[];
  read: (key: string) => string | null;
  limit?: number;
}) {
  const { read, limit = maxSavedPassages } = options;
  const saved = options.keys.filter((key) => key.startsWith(passagePrefix));
  if (saved.length <= limit) {
    return [];
  }
  return saved
    .map((key) => ({ key, savedAt: passageAge(read, key) }))
    .toSorted((one, other) => one.savedAt - other.savedAt)
    .slice(0, saved.length - limit)
    .map(({ key }) => key);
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
