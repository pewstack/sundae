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

const requestTimeout = 6000;

async function request<Result>(controller: AbortController, pending: Promise<Result>) {
  // Release the UI even if a host finishes after cancellation or ignores the signal.
  const cancelled = Promise.withResolvers<false>();
  const { signal } = controller;
  function cancel() {
    cancelled.resolve(false);
  }
  signal.addEventListener('abort', cancel);
  const timer = window.setTimeout(() => {
    controller.abort();
  }, requestTimeout);
  try {
    return await Promise.race([pending, cancelled.promise]);
  } catch {
    return false as const;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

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
  const refresh = useRef<(options?: { fresh: boolean }) => Promise<void>>(undefined);
  const writing = useRef<AbortController>(undefined);

  useEffect(() => {
    let latest: Sample | undefined;
    let active: AbortController | undefined;
    let timer: number;
    let closed = false;

    function cancelSync() {
      window.clearTimeout(timer);
      active?.abort();
      active = undefined;
    }

    async function sync() {
      if (closed || document.visibilityState === 'hidden') {
        return;
      }
      cancelSync();
      const poll = new AbortController();
      active = poll;
      const sent = performance.now();
      const input = { serviceId, start, device: liveDevice(), known: latest?.stamp };
      const response = await request(poll, load(input, poll.signal));
      if (active !== poll) {
        return;
      }
      active = undefined;
      timer = window.setTimeout(sync, 2000);
      const board = response && (response.board ?? latest?.board);
      const received = performance.now();
      if (!response || !board || received - sent > requestTimeout) {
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
      writing.current?.abort();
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

    refresh.current = async (options) => {
      if (options?.fresh) {
        latest = undefined;
      }
      await sync();
    };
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
      refresh.current = undefined;
      cancelSync();
      writing.current?.abort();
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
    const write = new AbortController();
    writing.current = write;
    const sync = refresh.current;
    setPending(true);
    setError(undefined);
    const input = { device: liveDevice(), serviceId, start, token, command };
    const result = await request(write, change(input, write.signal));
    if (sync === refresh.current) {
      if (result !== 'ok') {
        setError(result === 'conflict' ? 'conflict' : 'failed');
      }
      // Discard the stamp after a lost response. Never replay a command.
      await sync?.({ fresh: result === false });
    }
    writing.current = undefined;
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
