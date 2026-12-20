import { useState, useSyncExternalStore } from 'react';

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener('dashboard-pins', notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener('dashboard-pins', notify);
  };
}

export function useDashboardPins(options: {
  userId: string;
  churchId: string | null;
  appId: string;
}) {
  const key = `sundae.dashboard.pins.${options.userId}.${options.churchId ?? 'platform'}.${options.appId}`;
  const [temporary, setTemporary] = useState<readonly string[]>();
  const saved = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );

  function updatePins(next: readonly string[]) {
    try {
      localStorage.setItem(key, next.join(','));
      setTemporary(undefined);
      // The browser only fires storage events in other tabs.
      window.dispatchEvent(new Event('dashboard-pins'));
    } catch {
      // Keep navigation usable when browser storage is blocked.
      setTemporary(next);
    }
  }

  // Pins saved before workspace URLs included the old dashboard prefix.
  const pins = saved?.split(',').map((path) => path.replace(/^\/dashboard\//u, '/')) ?? [];
  return { pins: temporary ?? pins, updatePins };
}
