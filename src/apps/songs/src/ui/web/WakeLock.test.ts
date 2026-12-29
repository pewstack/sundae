import { describe, expect, it, vi } from 'vitest';
import { keepScreenAwake } from './WakeLock';

function fixture() {
  const controller = new AbortController();
  const lock = Object.assign(new EventTarget(), {
    released: false,
    release: vi.fn<WakeLockSentinel['release']>().mockResolvedValue(),
  });
  const onLost = vi.fn<() => void>();
  const request = vi.fn<() => Promise<typeof lock>>().mockResolvedValue(lock);
  const options = { request, signal: controller.signal, onLost };
  return { lock, controller, options };
}

describe(keepScreenAwake, () => {
  it('releases the screen without a warning after a deliberate exit', async () => {
    const { lock, controller, options } = fixture();
    await keepScreenAwake(options);

    expect(lock.release).not.toHaveBeenCalled();

    controller.abort();

    expect(lock.release).toHaveBeenCalledOnce();
    expect(options.onLost).not.toHaveBeenCalled();
  });

  it('releases a lock granted after Stage closes', async () => {
    const { lock, controller, options } = fixture();
    const pending = keepScreenAwake(options);
    controller.abort();
    await pending;

    expect(lock.release).toHaveBeenCalledOnce();
    expect(options.onLost).not.toHaveBeenCalled();
  });

  it('reports a lock revoked by the device', async () => {
    const { lock, controller, options } = fixture();
    await keepScreenAwake(options);
    lock.released = true;
    lock.dispatchEvent(new Event('release'));
    controller.abort();

    expect(lock.release).not.toHaveBeenCalled();
    expect(options.onLost).toHaveBeenCalledOnce();
  });

  it('reports a denied request without failing the rehearsal', async () => {
    const { options } = fixture();
    options.request.mockRejectedValue(new Error('Denied'));
    await keepScreenAwake(options);

    expect(options.onLost).toHaveBeenCalledOnce();
  });
});
