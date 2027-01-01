import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type {
  ChartTarget,
  Collection,
  PreferenceEdit,
  SongLookup,
  SongsActions,
  SongsChange,
  SongsChangeQuery,
  SongsFailure,
  SongsResult,
  SongsQuery,
  SongsSnapshot,
} from '../../contracts';
import { initialFilters } from '../../Library';
import { applyPreference } from '../../Preferences';
import { busy } from './SongsActivity';
import type { SongsActivity } from './SongsActivity';

// Only library navigation changes the active chart on the server. Rehearsal entries
// share a bounded set of immutable pins, including repeated appearances.
function queryKey(query: SongsQuery, snapshot?: SongsSnapshot) {
  if (query.section === 'collections') {
    return JSON.stringify([query.section, query.collection ?? snapshot?.collections[0]?.id]);
  }
  const { tab, key, page, descending } = query.filters;
  return JSON.stringify([
    query.section,
    query.song,
    query.song ? undefined : query.previewId,
    Boolean(query.archived),
    query.search?.trim() ?? '',
    tab,
    key,
    page,
    descending,
  ]);
}

function afterChange(query: SongsQuery, change: SongsChange): SongsChangeQuery {
  if (change.type === 'publish') {
    return { section: 'library', song: change.song.id, filters: initialFilters };
  }
  if (query.section === 'library') {
    const { search, ...view } = query;
    if (search) {
      return null;
    }
    return change.type === 'archive' ? { ...view, song: undefined } : view;
  }
  if (change.type === 'collection') {
    return { ...query, collection: change.collection.id };
  }
  return query;
}

/**
 * Keeps one account and church in memory until the host switches workspaces.
 * @param actions - Authenticated operations for the current church.
 * @param query - Requested library page or rehearsal.
 * @param activity - Reports when an editor or overlay is open, if the host tracks one.
 * @returns The latest snapshot and controls for saving or refreshing it.
 */
export function useSongsSnapshot(
  actions: SongsActions,
  query: SongsQuery,
  activity?: SongsActivity,
) {
  const [data, setData] = useState<Extract<SongsResult, { status: 'ok' }> & { key: string }>();
  const [error, setError] = useState<SongsFailure>();
  const [pending, setPending] = useState<PreferenceEdit[]>([]);
  const [accessRevision, setAccessRevision] = useState(0);
  const requests = useRef(0);
  const key = queryKey(query, data?.snapshot);

  function fail(status: SongsFailure) {
    setError(status);
    if (status === 'unavailable' || status === 'missing_record') {
      requests.current += 1;
      setData(undefined);
      setPending([]);
    }
    return false;
  }

  async function verifyChart(chart: ChartTarget) {
    try {
      const status = await actions.verifyChart(chart);
      return status === 'ok' || fail(status);
    } catch {
      return fail('failed');
    }
  }

  async function lookup(request: SongLookup) {
    try {
      const result = await actions.lookup(request);
      if (!result || (result.type === 'revision' && !result.song)) {
        fail('unavailable');
      }
      return result;
    } catch {
      fail('failed');
      return null;
    }
  }

  async function verify(sharedId?: string) {
    try {
      const access = await actions.verify();
      if (!access) {
        return fail('unavailable');
      }
      const shared = new Set(access.publicCollectionIds);
      const allowed = sharedId === undefined || shared.has(sharedId);
      const visible = (item: Collection) => !item.isPublic || shared.has(item.id);
      const { grants } = access;
      if (
        !data ||
        (grants.canEditLibrary === data.grants.canEditLibrary &&
          grants.sharedCollections === data.grants.sharedCollections &&
          data.snapshot.collections.every(visible))
      ) {
        return allowed;
      }
      // Discard older reads immediately and let the load effect retry any interrupted navigation.
      requests.current += 1;
      setAccessRevision(requests.current);
      // Keep the stage order on refresh. Losing shared access hides even a collection
      // the musician owns, whereas an owner who unshared it can keep the private copy.
      const previous = data.snapshot.collections;
      setData((current) => {
        if (!current || current.snapshot.collections !== previous) {
          return current;
        }
        const collections = previous.flatMap((item) => {
          if (visible(item)) {
            return [item];
          }
          return item.isOwner && grants.sharedCollections !== 'none'
            ? [{ ...item, isPublic: false, isLocked: false }]
            : [];
        });
        return { ...current, grants, snapshot: { ...current.snapshot, collections } };
      });
      return allowed;
    } catch {
      return fail('failed');
    }
  }

  async function refresh(background = false) {
    requests.current += 1;
    const { current } = requests;
    try {
      const result = await actions.read(query);
      if (current !== requests.current) {
        return;
      }
      if (result.status === 'ok') {
        // An editor or dialog may have opened while a background request was in flight.
        if (background && data && busy(activity)) {
          return;
        }
        setData({ ...result, key: queryKey(query, result.snapshot) });
        setError(undefined);
      } else {
        fail(result.status);
      }
    } catch {
      if (current === requests.current) {
        fail('failed');
      }
    }
  }

  const onReturn = useEffectEvent(() => {
    // Background refresh must not replace an editor's base version or an open stage chart.
    if (data && (busy(activity) || error || pending.length)) {
      void verify();
    } else {
      void refresh(true);
    }
  });

  const recheck = useEffectEvent(() => {
    if (data && document.visibilityState === 'visible') {
      void verify();
    }
  });

  const page = data?.snapshot.page;
  // A preference save cancels this view's read. Retry stale favorites once all edits settle.
  const refreshFavorites =
    data?.key === key &&
    pending.length === 0 &&
    page?.filters.tab === 'favorites' &&
    page.items.some(({ song }) => !data?.snapshot.preferences.favorites?.includes(song.songId));
  const load = useEffectEvent(() => {
    void refresh();
  });

  const search = query.section === 'library' ? query.search?.trim() : undefined;
  const loadKey =
    (data?.key === key && !refreshFavorites) || error === 'unavailable'
      ? undefined
      : `${accessRevision}:${key}`;
  useEffect(() => {
    requests.current += 1;
    const timer = loadKey ? window.setTimeout(load, search ? 150 : 0) : undefined;
    return () => {
      window.clearTimeout(timer);
    };
  }, [loadKey, search]);

  useEffect(() => {
    function checkAccess(event: FocusEvent | PageTransitionEvent) {
      if ('persisted' in event && !event.persisted) {
        return;
      }
      if (document.visibilityState === 'visible') {
        onReturn();
      }
    }
    const timer = window.setInterval(recheck, 30_000);
    window.addEventListener('focus', checkAccess);
    window.addEventListener('pageshow', checkAccess);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', checkAccess);
      window.removeEventListener('pageshow', checkAccess);
    };
  }, []);

  async function save(change: SongsChange) {
    // A preference save can overlap navigation. Only cancel a refresh of this same view.
    if (data?.key === key) {
      requests.current += 1;
    }
    const next = afterChange(query, change);
    setError(undefined);
    try {
      const result = await actions.change(change, next);
      if (result.status === 'preferences') {
        if (change.type !== 'preferences') {
          return fail('failed');
        }
        // Keep the open rehearsal on its chosen chart even if another editor just changed the collection.
        setData(
          (current) =>
            current && {
              ...current,
              grants: result.grants,
              snapshot: {
                ...current.snapshot,
                preferences: result.preferences,
                collections:
                  result.grants.sharedCollections === 'none'
                    ? current.snapshot.collections.filter((item) => !item.isPublic)
                    : current.snapshot.collections,
              },
            },
        );
      } else if (result.status === 'ok' || result.status === 'saved') {
        // Reload a private search through read after navigation, independently of the save.
        setData(
          result.status === 'ok' && next
            ? { ...result, key: queryKey(next, result.snapshot) }
            : undefined,
        );
      } else {
        return fail(result.status);
      }
      return true;
    } catch {
      return fail('failed');
    }
  }

  async function savePreferences(edit: PreferenceEdit) {
    setPending((current) => [...current, edit]);
    await save({ type: 'preferences', edit });
    setPending((current) => current.filter((item) => item !== edit));
  }

  let preferences = data?.snapshot.preferences;
  if (preferences) {
    for (const edit of pending) {
      preferences = applyPreference(preferences, edit);
    }
  }

  const loading = key !== data?.key;
  return {
    data: loading && query.section === 'collections' ? undefined : data,
    error,
    loading,
    refresh: () => {
      void refresh();
    },
    lookup,
    save,
    verify,
    verifyChart,
    savePreferences,
    preferences,
  };
}
