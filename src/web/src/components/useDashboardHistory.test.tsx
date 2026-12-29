import { describe, expect, it } from 'vitest';
import { renderHook } from 'vitest-browser-react';
import { DashboardVisits, usePrivateSearch } from './useDashboardHistory';

describe(usePrivateSearch, () => {
  it('isolates the search on one history entry by both user and church', async () => {
    const visits: React.ContextType<typeof DashboardVisits> = { current: new Map() };
    const { result, rerender, act } = await renderHook(
      (scope?: string) => usePrivateSearch(scope ?? 'owner.north'),
      {
        wrapper: (props) => <DashboardVisits value={visits}>{props.children}</DashboardVisits>,
      },
    );
    await act(() => {
      result.current.navigate({ url: window.location.href, search: 'unreleased verse' });
    });

    expect(result.current.search).toBe('unreleased verse');

    await rerender('guest.north');

    expect(result.current.search).toBe('');

    await rerender('owner.south');

    expect(result.current.search).toBe('');

    await rerender('owner.north');

    expect(result.current.search).toBe('unreleased verse');
  });
});
