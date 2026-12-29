import { guardNavigation } from './GuardedNavigation';

// Without Navigation API indices, remember the order of this document's opaque
// visit IDs. A replace keeps its ID, a push drops any abandoned Forward entries.
export function installHistoryFallback() {
  const { history } = window;
  const pushState = history.pushState.bind(history);
  const replaceState = history.replaceState.bind(history);
  const entries: string[] = [crypto.randomUUID()];
  let index = 0;
  let restoring = false;

  history.replaceState = (state, unused, url) => {
    replaceState({ ...state, dashboardEntry: entries[index] }, unused, url);
  };
  history.pushState = (state, unused, url) => {
    const dashboardEntry = crypto.randomUUID();
    pushState({ ...state, dashboardEntry }, unused, url);
    index += 1;
    entries.splice(index, entries.length - index, dashboardEntry);
  };
  history.replaceState(history.state, '');

  function traverse(event: PopStateEvent) {
    const key: unknown = event.state?.dashboardEntry;
    let target = typeof key === 'string' ? entries.indexOf(key) : -1;
    if (target === -1) {
      // Following a fragment link creates a same-document entry without pushState.
      target = index + 1;
      const dashboardEntry = crypto.randomUUID();
      replaceState({ ...event.state, dashboardEntry }, '');
      entries.splice(target, entries.length - target, dashboardEntry);
    }
    const delta = target - index;
    function resume() {
      history.go(delta);
    }
    if (restoring || (delta && guardNavigation(resume))) {
      // popstate cannot be cancelled. Keep both traversals away from the router
      // and the dashboard's focus/search restoration until discard is confirmed.
      event.stopImmediatePropagation();
      restoring = delta !== 0;
      if (restoring) {
        history.go(-delta);
      }
      return;
    }
    index = target;
  }

  window.addEventListener('popstate', traverse, true);
  return () => {
    window.removeEventListener('popstate', traverse, true);
    history.pushState = pushState;
    history.replaceState = replaceState;
  };
}
