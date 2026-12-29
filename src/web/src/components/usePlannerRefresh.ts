import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

type Check = () => Promise<boolean>;

// Skip hidden tabs and never queue a second poll behind a slow connection.
// Focus and the normal access checks remain available during a network failure.
export function subscribeToPlans(hasChanges: Check) {
  return (notify: () => void) => {
    let disposed = false;
    let pending = false;
    async function check() {
      if (pending || document.visibilityState !== 'visible') {
        return;
      }
      pending = true;
      try {
        if ((await hasChanges()) && !disposed) {
          notify();
        }
      } catch {
        // The next check will retry after reconnecting.
      } finally {
        pending = false;
      }
    }
    const timer = window.setInterval(() => {
      void check();
    }, 3000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  };
}

export function usePlannerRefresh(hasChanges?: Check) {
  const router = useRouter();
  useEffect(() => {
    function refresh() {
      if (document.visibilityState === 'visible') {
        router.refresh();
      }
    }
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('pageshow', refresh);
    const timer = window.setInterval(refresh, 30_000);
    const unsubscribe = hasChanges && subscribeToPlans(hasChanges)(refresh);
    return () => {
      unsubscribe?.();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pageshow', refresh);
      window.clearInterval(timer);
    };
  }, [router, hasChanges]);
}
