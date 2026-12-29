type ScreenLock = EventTarget & Pick<WakeLockSentinel, 'released' | 'release'>;

/**
 * Releases the screen lock even if the musician leaves Stage before the request resolves.
 * @param options - Browser request, lifetime of the user's opt-in and unexpected loss handler.
 * @returns A promise that settles when the browser answers the request.
 */
export async function keepScreenAwake(options: {
  request: () => Promise<ScreenLock>;
  signal: AbortSignal;
  onLost: () => void;
}) {
  const { signal, onLost } = options;
  try {
    const lock = await options.request();
    if (signal.aborted) {
      await lock.release();
    } else if (lock.released) {
      onLost();
    } else {
      lock.addEventListener('release', onLost, { once: true, signal });
      signal.addEventListener(
        'abort',
        () => {
          if (!lock.released) {
            void lock.release();
          }
        },
        { once: true },
      );
    }
  } catch {
    if (!signal.aborted) {
      onLost();
    }
  }
}
