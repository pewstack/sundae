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
    let request = 0;
    let timer: number;
    let closed = false;

    async function sync() {
      if (closed || document.visibilityState === 'hidden') {
        return;
      }
      window.clearTimeout(timer);
      request += 1;
      const sequence = request;
      const sent = performance.now();
      const response = await load({
        serviceId,
        start,
        device: liveDevice(),
        known: latest?.stamp,
      }).catch(() => false as const);
      if (closed || sequence !== request) {
        return;
      }
      timer = window.setTimeout(sync, 2000);
      const board = response && (response.board ?? latest?.board);
      const received = performance.now();
      if (!response || !board || received - sent > 6000) {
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
      request += 1;
      window.clearTimeout(timer);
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
      window.clearTimeout(timer);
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
