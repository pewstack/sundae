import { createContext, use, useEffect, useEffectEvent, useState } from 'react';
import type { Song, SongLookup, SongLookupResult, SongsActions } from '../../contracts';

export const SongLookupContext = createContext<SongsActions['lookup'] | undefined>(undefined);

// Ignore late results from a different version preview or picker search.
export function useSongLookup(query?: SongLookup, snapshot?: Song) {
  const lookup = use(SongLookupContext);
  const [response, setResponse] = useState<{
    key: string;
    result: SongLookupResult | null;
    snapshot?: Song;
  }>();
  const key = query && JSON.stringify(query);
  const load = useEffectEvent(async () => (query && lookup ? await lookup(query) : null));
  const debounce = query?.type === 'picker' && Boolean(query.search);
  useEffect(() => {
    let cancelled = false;
    const timer =
      key &&
      window.setTimeout(
        async () => {
          const result = await load();
          if (!cancelled) {
            setResponse({ key, result, snapshot });
          }
        },
        debounce ? 150 : 0,
      );
    return () => {
      cancelled = true;
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, [key, debounce, snapshot]);
  return response?.key === key && response?.snapshot === snapshot ? response?.result : undefined;
}

export function useRevision(current: Song, revisionId: string) {
  const result = useSongLookup(
    revisionId === current.revisionId ? undefined : { type: 'revision', revisionId },
    current,
  );
  if (revisionId === current.revisionId) {
    return { song: current };
  }
  if (!result) {
    return { song: result };
  }
  return result.type === 'revision' &&
    result.song?.songId === current.songId &&
    result.song.revisionId === revisionId
    ? { song: result.song, annotations: result.annotations }
    : { song: null };
}
