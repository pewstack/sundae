import type { Appearance, MusicHistory, MusicPlacement, SongHistory } from './contracts';
import { dateAtOffset } from './Schedule';

type SongEvents = Pick<SongHistory, 'songId' | 'title' | 'appearances'>;
export type Evidence = Omit<Appearance, 'placement'> & {
  songId: string;
  title: string;
  placement?: MusicPlacement | null;
};

// Input is chronological by instant, with service order breaking ties.
export function summarizeSong(
  source: SongEvents,
  period: Pick<MusicHistory, 'from' | 'through'>,
): SongHistory {
  const song: SongHistory = {
    songId: source.songId,
    title: source.title,
    appearances: source.appearances,
    scheduled: 0,
    performed: 0,
    upcoming: 0,
  };
  let onlyEarlierPerformances = true;
  for (const event of source.appearances) {
    const recent = event.date >= period.from && event.date <= period.through;
    if (event.evidence === 'upcoming') {
      song.upcoming += 1;
    } else if (event.evidence === 'performed') {
      if (!song.lastPerformed && recent) {
        song.rotation = 'introduced';
      }
      onlyEarlierPerformances &&= event.date < period.from;
      song.lastPerformed = event.date;
      song.performed += Number(recent);
    } else {
      song.lastScheduled = event.date;
      song.scheduled += Number(recent);
    }
  }
  // An already confirmed service can be a day ahead of the church calendar.
  if (song.lastPerformed && !song.rotation) {
    song.rotation = onlyEarlierPerformances ? 'inactive' : undefined;
  }
  return song;
}

export function summarizeHistory(rows: Evidence[], through: string): MusicHistory {
  const period = { from: dateAtOffset(through, -89), through };
  const songs = new Map<string, SongEvents>();
  for (const { songId, title, placement, ...event } of rows) {
    const song: SongEvents = songs.get(songId) ?? {
      songId,
      title,
      appearances: [],
    };
    song.appearances.push(placement ? { ...event, placement } : event);
    songs.set(songId, song);
  }
  return {
    ...period,
    songs: [...songs.values()]
      .map((song) => summarizeSong(song, period))
      .toSorted((a, b) => a.title.localeCompare(b.title)),
  };
}
