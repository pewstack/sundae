import { useEffect, useRef, useState } from 'react';
import type { LiveActions, LiveBoard, LiveCommand, LiveTime } from '../../contracts';

type Sample = {
  source: LiveActions['load'];
  stamp: string;
  board: LiveBoard;
  offset: number;
  received: number;
};
type Status = 'connecting' | 'disconnected' | 'unavailable';

const readTimeout = 6000;

// A browser tab keeps control across panel changes. A full reload requires an explicit takeover.
let deviceId: string | undefined;
function liveDevice() {
  deviceId ??= crypto.randomUUID();
  return deviceId;
}

export function useLive(actions: LiveActions, time: LiveTime) {
  const { load, change } = actions;
  const { serviceId, start } = time;
  const [sample, setSample] = useState<Sample>();
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState<Status>('connecting');
  const [error, setError] = useState<'conflict' | 'failed'>();
  const [pending, setPending] = useState(false);
  const refresh = useRef<() => Promise<void>>(undefined);
  const writing = useRef(false);

  useEffect(() => {
    let latest: Sample | undefined;
    let active: PromiseWithResolvers<false> | undefined;
    let timer: number;
    let closed = false;

    function cancelSync() {
      window.clearTimeout(timer);
      // Release a command waiting for its read even when another refresh supersedes it.
      active?.resolve(false);
      active = undefined;
    }

    async function sync() {
      if (closed || document.visibilityState === 'hidden') {
        return;
      }
      cancelSync();
      const deadline = Promise.withResolvers<false>();
      active = deadline;
      timer = window.setTimeout(deadline.resolve, readTimeout, false);
      const sent = performance.now();
      const read = load({
        serviceId,
        start,
        device: liveDevice(),
        known: latest?.stamp,
      });
      const response = await Promise.race([read, deadline.promise]).catch(() => false as const);
      if (active !== deadline) {
        return;
      }
      active = undefined;
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, 2000);
      const board = response && (response.board ?? latest?.board);
      const received = performance.now();
      if (!response || !board || received - sent > readTimeout) {
        latest = undefined;
        setSample(undefined);
        setStatus(response === null ? 'unavailable' : 'disconnected');
        return;
      }
      // Extrapolate between polls using a monotonic clock, independent of the device's timezone and wall clock.
      const offset = response.now - (sent + received) / 2;
      latest = { source: load, board, stamp: response.stamp, received, offset };
      setTick(received);
      setSample(latest);
    }

    function hide() {
      cancelSync();
      latest = undefined;
      setSample(undefined);
      setStatus('disconnected');
    }

    function visibility() {
      if (document.visibilityState === 'hidden') {
        hide();
      } else {
        void sync();
      }
    }

    refresh.current = sync;
    void sync();
    const clock = window.setInterval(() => {
      if (latest) {
        setTick(performance.now());
      }
    }, 250);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pageshow', sync);
    window.addEventListener('offline', hide);
    window.addEventListener('online', sync);
    return () => {
      closed = true;
      cancelSync();
      window.clearInterval(clock);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('offline', hide);
      window.removeEventListener('online', sync);
    };
  }, [load, serviceId, start]);

  const stale = sample && tick - sample.received > 7000;
  const board = stale || sample?.source !== load ? undefined : sample.board;

  async function send(command: LiveCommand) {
    const token = board?.backstage?.token;
    if (!token || !change || writing.current) {
      return false;
    }
    writing.current = true;
    setPending(true);
    setError(undefined);
    const result = await change({ device: liveDevice(), serviceId, start, token, command }).catch(
      () => 'failed',
    );
    if (result !== 'ok') {
      setError(result === 'conflict' ? 'conflict' : 'failed');
    }
    // Read back committed state even after a lost response. Never replay a command.
    await refresh.current?.();
    writing.current = false;
    setPending(false);
    return result === 'ok';
  }

  return {
    board,
    status: stale ? ('disconnected' as const) : status,
    now: sample ? tick + sample.offset : 0,
    send,
    pending,
    error,
    refresh: async () => {
      await refresh.current?.();
    },
  };
}

export type LiveSession = ReturnType<typeof useLive>;
