import { useEffect, useRef, useState } from 'react';
import { stalePassageKeys, validPassage } from '../../Practice';
import type { Passage } from '../../Practice';

function savedPassage(key: string, duration: number) {
  try {
    const points: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return validPassage(points, duration) ? points : null;
  } catch {
    // Playback is still available if the browser blocks storage.
    return null;
  }
}

function repeat(audio: HTMLAudioElement, loop: Passage) {
  // Media timeupdate events alone can be a quarter second apart.
  function check() {
    if (!audio.paused && audio.currentTime >= loop.end) {
      audio.currentTime = loop.start;
    }
  }
  async function restart() {
    audio.currentTime = loop.start;
    try {
      await audio.play();
    } catch {
      audio.pause();
    }
  }
  let timer: number | undefined;
  function start() {
    window.clearInterval(timer);
    timer = window.setInterval(check, 25);
  }
  function stop() {
    window.clearInterval(timer);
  }
  if (!audio.paused) {
    start();
  }
  audio.addEventListener('play', start);
  audio.addEventListener('pause', stop);
  audio.addEventListener('ended', restart);
  return () => {
    stop();
    audio.removeEventListener('play', start);
    audio.removeEventListener('pause', stop);
    audio.removeEventListener('ended', restart);
  };
}

export function useRecording(options: {
  storageKey: string;
  read: (signal: AbortSignal) => Promise<Blob>;
}) {
  const { storageKey, read } = options;
  const player = useRef<HTMLAudioElement>(null);
  const request = useRef<AbortController>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [loop, setLoop] = useState<Passage>();
  const [points, setPoints] = useState<Partial<Passage>>({});
  const [storageFailed, setStorageFailed] = useState(false);

  useEffect(() => {
    function release() {
      request.current?.abort();
      const audio = player.current;
      if (audio) {
        audio.pause();
        URL.revokeObjectURL(audio.src);
        audio.removeAttribute('src');
        audio.load();
        player.current = null;
      }
    }
    function stop() {
      release();
      setPlaying(false);
      setPosition(0);
      setDuration(0);
      setLoop(undefined);
    }
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      release();
    };
  }, []);

  useEffect(() => (loop && player.current ? repeat(player.current, loop) : undefined), [loop]);

  async function load() {
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    // A blob makes seeking independent of HTTP range support on the storage route.
    const blob = await read(signal);
    signal.throwIfAborted();
    const audio = new Audio();
    player.current = audio;
    audio.addEventListener(
      'loadedmetadata',
      () => {
        const saved = savedPassage(storageKey, audio.duration);
        setDuration(audio.duration);
        setPoints(saved ?? {});
        setLoop(saved ?? undefined);
        if (saved) {
          audio.currentTime = saved.start;
        }
      },
      { signal },
    );
    audio.addEventListener(
      'timeupdate',
      () => {
        setPosition(audio.currentTime);
      },
      { signal },
    );
    function update() {
      setPlaying(!audio.paused);
    }
    audio.addEventListener('pause', update, { signal });
    audio.addEventListener('play', update, { signal });
    audio.addEventListener(
      'error',
      () => {
        setFailed(true);
        setPlaying(false);
      },
      { signal },
    );
    audio.src = URL.createObjectURL(blob);
    return audio;
  }

  async function toggle() {
    if (playing) {
      if (player.current) {
        player.current.pause();
      } else {
        request.current?.abort();
      }
      setPlaying(false);
      return;
    }
    setFailed(false);
    setPlaying(true);
    try {
      const audio = player.current ?? (await load());
      await audio.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setFailed(true);
        setPlaying(false);
      }
    }
  }

  function seek(value: number) {
    if (player.current) {
      if (loop && (value < loop.start || value >= loop.end)) {
        setLoop(undefined);
      }
      player.current.currentTime = value;
      setPosition(value);
    }
  }

  function mark(point: keyof Passage) {
    setLoop(undefined);
    setPoints({ ...points, [point]: player.current?.currentTime });
  }

  function save(passage?: Passage) {
    setLoop(passage);
    setPoints(passage ?? {});
    if (passage && player.current) {
      player.current.currentTime = passage.start;
    }
    try {
      if (passage) {
        localStorage.setItem(storageKey, JSON.stringify({ ...passage, savedAt: Date.now() }));
        const stale = stalePassageKeys({
          keys: Object.keys(localStorage),
          read: (key) => localStorage.getItem(key),
        });
        for (const key of stale) {
          localStorage.removeItem(key);
        }
      } else {
        localStorage.removeItem(storageKey);
      }
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }
  return {
    playing,
    failed,
    toggle,
    position,
    duration,
    seek,
    loop,
    points,
    mark,
    save,
    storageFailed,
  };
}
