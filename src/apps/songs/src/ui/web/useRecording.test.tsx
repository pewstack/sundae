import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from 'vitest-browser-react';
import { useRecording } from './useRecording';

describe(useRecording, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cancels a pending file when the musician leaves the chart', async () => {
    const pending = Promise.withResolvers<Blob>();
    const read = vi.fn<(signal: AbortSignal) => Promise<Blob>>().mockReturnValue(pending.promise);
    const urls = vi.spyOn(URL, 'createObjectURL');
    const { result, act, unmount } = await renderHook(() =>
      useRecording({ storageKey: 'take', read }),
    );

    expect(read).not.toHaveBeenCalled();

    let loading: Promise<void> | undefined;
    await act(() => {
      loading = result.current.toggle();
    });

    expect(result.current.playing).toBeTruthy();

    await unmount();

    expect(read.mock.calls[0]?.[0].aborted).toBeTruthy();

    pending.resolve(new Blob());
    await loading;

    expect(urls).not.toHaveBeenCalled();
  });

  it('returns to paused after an unavailable attachment and allows another request', async () => {
    const read = vi.fn<() => Promise<Blob>>().mockRejectedValue(new Error('Unavailable'));
    const { result, act } = await renderHook(() => useRecording({ storageKey: 'take', read }));
    await act(result.current.toggle);

    expect(result.current.failed).toBeTruthy();
    expect(result.current.playing).toBeFalsy();

    await act(result.current.toggle);

    expect(read).toHaveBeenCalledTimes(2);
  });
});
