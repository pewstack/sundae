import { useEffect, useEffectEvent, useState } from 'react';
import type { HistoryAction, HistoryQuery, MusicHistory, SongHistory } from '../../contracts';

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
    let generation = 0;
    async function refresh() {
      if (!query) {
        return;
      }
      generation += 1;
      const current = generation;
      const result = await load(query).catch(() => null);
      if (current === generation) {
        setData({ query, result });
      }
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) {
        void refresh();
      }
    }
    const delay = query && 'search' in query && query.search ? 200 : 0;
    const pending = query ? window.setTimeout(refresh, delay) : undefined;
    const timer = parent ? undefined : window.setInterval(refresh, 30_000);
    if (!parent) {
      window.addEventListener('focus', refresh);
      window.addEventListener('online', refresh);
      window.addEventListener('pageshow', restore);
    }
    return () => {
      generation += 1;
      window.clearTimeout(pending);
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pageshow', restore);
    };
  }, [query, parent]);
  return { current: data?.query === query ? data?.result : undefined, last: data };
}
