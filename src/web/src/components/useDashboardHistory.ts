import type { LibraryCriteria } from '@sundae/app-songs/contracts';
import { usePathname, useSearchParams } from 'next/navigation';
import { createContext, use, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

type Visit = {
  top?: number;
  focus?: string;
  query?: string;
  search?: { scope: string; text: string; criteria?: LibraryCriteria };
};

// DashboardWorkspace is keyed by account, organization and church. Its visits never leave memory.
export const DashboardVisits = createContext<React.RefObject<Map<string, Visit>> | null>(null);

function entryKey() {
  const key: unknown = window.navigation?.currentEntry?.key ?? window.history.state?.dashboardEntry;
  return typeof key === 'string' ? key : undefined;
}

function currentEntry() {
  const key = entryKey();
  if (key) {
    return key;
  }
  // Older browsers lack the Navigation API. Only an opaque ID goes in history.state.
  const dashboardEntry = crypto.randomUUID();
  window.history.replaceState({ ...window.history.state, dashboardEntry }, '');
  return dashboardEntry;
}

function subscribe(notify: () => void) {
  window.addEventListener('popstate', notify);
  window.addEventListener('dashboard-search', notify);
  return () => {
    window.removeEventListener('popstate', notify);
    window.removeEventListener('dashboard-search', notify);
  };
}

export function usePrivateSearch(scope: string) {
  const visits = use(DashboardVisits);
  if (!visits) {
    throw new Error('Private search requires a dashboard workspace');
  }
  const search = useSyncExternalStore(
    subscribe,
    () => {
      const key = entryKey();
      const saved = key ? visits.current.get(key)?.search : undefined;
      return saved?.scope === scope ? saved : undefined;
    },
    () => null,
  );

  const navigate = (options: {
    url: string;
    search?: string;
    criteria?: LibraryCriteria;
    replace?: boolean;
  }) => {
    if (options.url !== window.location.href) {
      if (options.replace) {
        window.history.replaceState({ dashboardEntry: currentEntry() }, '', options.url);
      } else {
        window.history.pushState(null, '', options.url);
      }
    }
    const key = currentEntry();
    visits.current.set(key, {
      ...visits.current.get(key),
      search:
        options.search || options.criteria
          ? { scope, text: options.search ?? '', criteria: options.criteria }
          : undefined,
    });
    window.dispatchEvent(new Event('dashboard-search'));
  };

  return { search: search?.text ?? '', criteria: search?.criteria, navigate };
}

// An app can still be loading its records when the shell restores the route.
function restoreFocus(element: HTMLElement, selector: string) {
  function focus() {
    const saved = element.querySelector<HTMLElement>(selector);
    // Focusing the tab that initiated navigation would activate it again and erase Forward.
    const target = saved?.matches('[role="tab"][aria-selected="false"]')
      ? saved.closest('[role="tablist"]')?.querySelector<HTMLElement>('[aria-selected="true"]')
      : saved;
    // A paged list keeps its previous rows inert while the requested results load.
    if (!target || target.closest('[inert]')) {
      return false;
    }
    target.focus({ preventScroll: true });
    return true;
  }
  const observer = new MutationObserver(() => {
    if (focus()) {
      observer.disconnect();
    }
  });
  // The URL can stay the same while another popstate listener restores a private search.
  // Wait for that render before focusing a row that may be about to become inert.
  const frame = requestAnimationFrame(() => {
    if (!focus()) {
      observer.observe(element, { childList: true, subtree: true, attributeFilter: ['inert'] });
    }
  });
  const stop = () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
  element.addEventListener('focusin', stop, { once: true });
  return () => {
    stop();
    element.removeEventListener('focusin', stop);
  };
}

// Next restores the URL (including filters) and the document scroll position.
// The workspace has its own scrolling element, and lives only for the current church.
export function useDashboardHistory() {
  const pathname = usePathname();
  const params = useSearchParams();
  const route = `${pathname}?${params.toString()}`;
  const content = useRef<HTMLDivElement>(null);
  const visits = useRef(new Map<string, Visit>());
  const [restored, setRestored] = useState<Visit & { route: string }>();

  useLayoutEffect(() => {
    function restore() {
      const url = new URL(window.location.href);
      const visit = visits.current.get(currentEntry());
      setRestored(visit && { ...visit, route: `${url.pathname}?${url.searchParams.toString()}` });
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
    const stop =
      element && visit?.focus && visit.query === undefined
        ? restoreFocus(element, visit.focus)
        : undefined;
    // A later click on a link to this route starts a fresh visit.
    return () => {
      stop?.();
      if (visit) {
        setRestored((latest) => (latest === visit ? undefined : latest));
      }
    };
  }, [route, restored]);

  function save(changes: Partial<Visit>) {
    const key = currentEntry();
    visits.current.set(key, { ...visits.current.get(key), ...changes });
  }

  return {
    visits,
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
