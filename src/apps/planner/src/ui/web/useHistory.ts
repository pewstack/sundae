import { useEffect, useEffectEvent, useState } from 'react';
import type {
  HistoryAction,
  HistoryQuery,
  MusicHistory,
  SongHistory,
  SongHistoryView,
} from '../../contracts';

// A summary refresh rerenders all expanded rows together. Collect their
// requests in this render only, never across workspaces or user sessions.
export function groupHistoryDetails(load: HistoryAction): HistoryAction {
  type Request = { query: SongHistoryView; resolve: (value: MusicHistory | null) => void };
  const pending: Request[] = [];
  async function flush() {
    const requests = pending.splice(0);
    const details = requests.map((entry) => entry.query);
    const result = await load(requests.length === 1 && details[0] ? details[0] : { details }).catch(
      () => null,
    );
    for (const { query, resolve } of requests) {
      resolve(
        result && { ...result, songs: result.songs.filter((song) => song.songId === query.songId) },
      );
    }
  }

  return async (query) => {
    if (!('songId' in query)) {
      return await load(query);
    }
    const { promise, resolve } = Promise.withResolvers<MusicHistory | null>();
    pending.push({ query, resolve });
    if (pending.length === 1) {
      queueMicrotask(() => {
        void flush();
      });
    }
    return await promise;
  };
}

// Only the workspace or a standalone panel polls. Expanded rows follow their
// parent summary's refresh instead of installing timers for every song.
export function useHistory(options: {
  load: HistoryAction;
  query?: HistoryQuery;
  parent?: SongHistory;
}) {
  const { query, parent } = options;
  const [data, setData] = useState<{ query: HistoryQuery; result: MusicHistory | null }>();
  const load = useEffectEvent(async (request: HistoryQuery) => await options.load(request));
  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (!query || loading || document.visibilityState !== 'visible') {
        return;
      }
      loading = true;
      const result = await load(query).catch(() => null);
      loading = false;
      if (active) {
        setData({ query, result });
      }
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) {
        void refresh();
      }
    }
    const delay = query && 'search' in query && query.search ? 200 : 0;
    const pending = !parent && query ? window.setTimeout(refresh, delay) : undefined;
    if (parent) {
      void refresh();
    }
    const timer = parent ? undefined : window.setInterval(refresh, 30_000);
    if (!parent) {
      document.addEventListener('visibilitychange', refresh);
      window.addEventListener('focus', refresh);
      window.addEventListener('online', refresh);
      window.addEventListener('pageshow', restore);
    }
    return () => {
      active = false;
      window.clearTimeout(pending);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pageshow', restore);
    };
  }, [query, parent]);
  return { current: data?.query === query ? data?.result : undefined, last: data };
}
