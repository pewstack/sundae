import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type {
  ChartTarget,
  PreferenceEdit,
  SongsActions,
  SongsChange,
  SongsFailure,
  SongsResult,
} from '../../contracts';
import { applyPreference } from '../../Preferences';

const openEditorOrDialog = '[role="dialog"], [data-song-editor]';

/**
 * Keeps one account and church in memory until the host switches workspaces.
 * @param actions Authenticated operations for the current church.
 * @returns The latest snapshot and controls for saving or refreshing it.
 */
export function useSongsSnapshot(actions: SongsActions) {
  const [data, setData] = useState<Extract<SongsResult, { status: 'ok' }>>();
  const [error, setError] = useState<SongsFailure>();
  const [pending, setPending] = useState<PreferenceEdit[]>([]);
  const requests = useRef(0);

  function fail(status: SongsFailure) {
    setError(status);
    if (status === 'unavailable' || status === 'missing_record') {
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

  async function verify(sharedId?: string) {
    try {
      const access = await actions.verify();
      if (!access) {
        return fail('unavailable');
      }
      const shared = new Set(access.publicCollectionIds);
      const previous = data?.snapshot.collections;
      if (previous?.some((item) => item.isPublic && !shared.has(item.id))) {
        // Drop revoked collections without replacing an open chart with a newer revision.
        const collections = previous.flatMap((item) => {
          if (!item.isPublic || shared.has(item.id)) {
            return [item];
          }
          return item.isOwner ? [{ ...item, isPublic: false }] : [];
        });
        setData((current) =>
          current?.snapshot.collections === previous
            ? { ...current, snapshot: { ...current.snapshot, collections } }
            : current,
        );
      }
      return sharedId === undefined || shared.has(sharedId);
    } catch {
      return fail('failed');
    }
  }

  async function refresh() {
    requests.current += 1;
    const { current } = requests;
    try {
      const result = await actions.read();
      if (current !== requests.current) {
        return;
      }
      if (result.status === 'ok') {
        // An editor or dialog may have opened while a background request was in flight.
        if (data && document.querySelector(openEditorOrDialog)) {
          return;
        }
        setData(result);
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
    if (data && (document.querySelector(openEditorOrDialog) || error || pending.length)) {
      void verify();
    } else {
      void refresh();
    }
  });

  const recheck = useEffectEvent(() => {
    if (data && document.visibilityState === 'visible') {
      void verify();
    }
  });

  useEffect(() => {
    const initial = window.setTimeout(() => {
      onReturn();
    }, 0);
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
      window.clearTimeout(initial);
      window.removeEventListener('focus', checkAccess);
      window.removeEventListener('pageshow', checkAccess);
    };
  }, []);

  async function save(change: SongsChange) {
    requests.current += 1;
    setError(undefined);
    try {
      const result = await actions.change(change);
      if (result.status === 'preferences') {
        if (change.type !== 'preferences') {
          return fail('failed');
        }
        // Keep the open rehearsal on its chosen chart even if another editor just changed the collection.
        setData(
          (current) =>
            current && {
              ...current,
              canEdit: result.canEdit,
              snapshot: { ...current.snapshot, preferences: result.preferences },
            },
        );
      } else if (result.status === 'ok') {
        setData(result);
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

  return {
    data,
    error,
    refresh,
    save,
    verify,
    verifyChart,
    savePreferences,
    preferences,
  };
}
