import { afterEach, describe, expect, it, vi } from 'vitest';
import { subscribeToPlans } from './usePlannerRefresh';

describe(subscribeToPlans, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('skips hidden tabs and retries a failed check without signaling an unchanged plan', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const check = vi
      .fn<() => Promise<boolean>>()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const notify = vi.fn<() => void>();
    const unsubscribe = subscribeToPlans(check)(notify);
    await vi.advanceTimersByTimeAsync(6000);

    expect(check).not.toHaveBeenCalled();

    visibility.mockReturnValue('visible');
    await vi.advanceTimersByTimeAsync(6000);

    expect(notify).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(3000);

    expect(notify).toHaveBeenCalledOnce();

    unsubscribe();
    await vi.advanceTimersByTimeAsync(6000);

    expect(check).toHaveBeenCalledTimes(3);
  });

  it('ignores a slow response after leaving a plan and avoids overlapping checks', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const response = Promise.withResolvers<boolean>();
    const check = vi.fn<() => Promise<boolean>>().mockReturnValue(response.promise);
    const notify = vi.fn<() => void>();
    const unsubscribe = subscribeToPlans(check)(notify);
    await vi.advanceTimersByTimeAsync(9000);

    expect(check).toHaveBeenCalledOnce();

    unsubscribe();
    response.resolve(true);
    await vi.advanceTimersByTimeAsync(3000);

    expect(notify).not.toHaveBeenCalled();
  });
});
