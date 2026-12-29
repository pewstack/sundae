import { describe, expect, it, vi } from 'vitest';
import { SongsDashboardHost } from './SongsDashboardHost';

const loadPlanner = vi.hoisted(() => vi.fn<() => Record<string, never>>(() => ({})));
vi.mock(import('@sundae/app-planner/ui/web'), loadPlanner);
vi.mock(import('@sundae/app-planner/ui/web/song-extras'), loadPlanner);

describe(SongsDashboardHost, () => {
  it('loads the workspace without importing Planner controls or editors', () => {
    expect(loadPlanner).not.toHaveBeenCalled();
  });
});
