import { useRouter } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from 'vitest-browser-react';
import type { FilterNavigation } from '@/libs/PlannerNavigation';
import { overviewPath, plannerPath } from '@/libs/PlannerNavigation';
import { usePlannerNavigation } from './usePlannerNavigation';

vi.mock(import('next/navigation'), () => ({ useRouter: vi.fn<typeof useRouter>() }));

describe(usePlannerNavigation, () => {
  const root = '/acme/north/planner';
  const list = { tab: 'upcoming', page: 0 } as const;

  it.each([
    {
      page: 'Plans',
      filters: { search: 'Private search' },
      path: (filterId?: string) => plannerPath(root, { ...list, filterId }),
    },
    {
      page: 'Overview',
      filters: { series: 'Private series', season: 'Private season' },
      path: (filterId?: string) => overviewPath(root, { filterId }),
    },
  ])('restores the private $page reference on Back after clearing filters', async (entry) => {
    const original = window.location.href;
    vi.mocked(useRouter, { partial: true }).mockReturnValue({
      push(url) {
        window.history.pushState(null, '', url);
      },
    });
    const id = crypto.randomUUID();
    const saveFilters = vi.fn<FilterNavigation['saveFilters']>().mockResolvedValue(id);
    const { result, act, rerender } = await renderHook((filterId?: string) =>
      usePlannerNavigation({ filterId, saveFilters }, filterId ? entry.filters : undefined),
    );
    await act(() => {
      result.current(entry);
    });

    await expect.poll(() => window.location.search).toBe(`?filter=${id}`);

    await rerender(id);
    await act(() => {
      result.current({ path: entry.path, filters: {} });
    });

    expect(window.location.search).toBe('');

    window.history.back();

    await expect.poll(() => window.location.search).toBe(`?filter=${id}`);
    expect(saveFilters).toHaveBeenCalledExactlyOnceWith(entry.filters);

    window.history.back();

    await expect.poll(() => window.location.href).toBe(original);
  });
});
