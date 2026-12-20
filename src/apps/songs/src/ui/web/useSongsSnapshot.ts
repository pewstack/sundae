import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type {
  Preferences,
  SongsActions,
  SongsChange,
  SongsFailure,
  SongsResult,
} from '../../contracts';

const openEditorOrDialog = '[role="dialog"], [data-song-editor]';

/**
 * Keeps one account and church in memory until the host switches workspaces.
 * @param actions Authenticated operations for the current church.
 * @returns The latest snapshot and controls for saving or refreshing it.
 */
export function useSongsSnapshot(actions: SongsActions) {
  const [data, setData] = useState<Extract<SongsResult, { status: 'ok' }>>();
  const [error, setError] = useState<SongsFailure>();
  const [pending, setPending] = useState<Preferences>();
  const requests = useRef(0);

  function fail(status: SongsFailure) {
    setError(status);
    if (status === 'unavailable') {
      setData(undefined);
      setPending(undefined);
    }
    return false;
  }

  async function verify() {
    try {
      return (await actions.verify()) || fail('unavailable');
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
    if (data && (document.querySelector(openEditorOrDialog) || error || pending)) {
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
              snapshot: { ...current.snapshot, preferences: change.preferences },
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

  async function savePreferences(preferences: Preferences) {
    setPending(preferences);
    await save({ type: 'preferences', preferences });
    setPending((current) => (current === preferences ? undefined : current));
  }

  return {
    data,
    error,
    refresh,
    save,
    verify,
    savePreferences,
    preferences: pending ?? data?.snapshot.preferences,
  };
}
