import { usePathname, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';

type Visit = { route: string; top?: number; focus?: string; query?: string };

// Next restores the URL (including filters) and the document scroll position.
// The workspace has its own scrolling element, and lives only for the current church.
export function useDashboardHistory() {
  const pathname = usePathname();
  const params = useSearchParams();
  const route = `${pathname}?${params.toString()}`;
  const content = useRef<HTMLDivElement>(null);
  const visits = useRef(new Map<string, Visit>());
  const [restored, setRestored] = useState<Visit>();

  useLayoutEffect(() => {
    function restore() {
      const url = new URL(window.location.href);
      const key = `${url.pathname}?${url.searchParams.toString()}`;
      setRestored(visits.current.get(key));
    }
    window.addEventListener('popstate', restore);
    return () => {
      window.removeEventListener('popstate', restore);
    };
  }, []);

  useLayoutEffect(() => {
    const visit = restored?.route === route ? restored : undefined;
    const element = content.current;
    if (element) {
      element.scrollTop = visit?.top ?? 0;
    }
    if (visit?.focus && visit.query === undefined) {
      element?.querySelector<HTMLElement>(visit.focus)?.focus({ preventScroll: true });
    }
    // A later click on a link to this route starts a fresh visit.
    return () => {
      if (visit) {
        setRestored((latest) => (latest === visit ? undefined : latest));
      }
    };
  }, [route, restored]);

  function save(changes: Partial<Visit>) {
    visits.current.set(route, { ...visits.current.get(route), route, ...changes });
  }

  return {
    route,
    query: restored?.route === route ? restored.query : undefined,
    saveSearch(query: string) {
      save({ query });
    },
    content: {
      ref: content,
      onScroll(event: React.UIEvent<HTMLDivElement>) {
        save({ top: event.currentTarget.scrollTop });
      },
      onFocusCapture(event: React.FocusEvent<HTMLDivElement>) {
        const { target } = event;
        const href = target.getAttribute('href');
        const name = target.getAttribute('name');
        let focus = target.id && `#${CSS.escape(target.id)}`;
        if (href) {
          focus = `a[href="${CSS.escape(href)}"]`;
        } else if (name) {
          focus = `[name="${CSS.escape(name)}"]`;
        }
        save({ focus, query: undefined });
      },
    },
  };
}
