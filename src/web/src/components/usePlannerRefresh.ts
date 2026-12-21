import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function usePlannerRefresh() {
  const router = useRouter();
  useEffect(() => {
    function refresh() {
      if (document.visibilityState === 'visible') {
        router.refresh();
      }
    }
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, [router]);
}
