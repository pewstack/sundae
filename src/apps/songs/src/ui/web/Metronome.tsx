import { Button } from '@sundae/design-system/components/button';
import { Input } from '@sundae/design-system/components/input';
import { cn } from '@sundae/design-system/lib/utils';
import { MetronomeIcon } from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { maxTempo, minTempo } from '../../Limits';
import { practiceMeter } from '../../Practice';

function click(options: { context: AudioContext; time: number; accent: boolean }) {
  const { context, time, accent } = options;
  const pulse = context.createOscillator();
  const gain = context.createGain();
  pulse.frequency.value = accent ? 1400 : 900;
  gain.gain.setValueAtTime(accent ? 0.22 : 0.14, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
  pulse.connect(gain).connect(context.destination);
  pulse.start(time);
  pulse.stop(time + 0.04);
}

async function startMetronome(options: {
  signal: AbortSignal;
  beats: number;
  tempo: () => number;
  onBeat: (beat: number) => void;
}) {
  const { signal, beats, tempo, onBeat } = options;
  const context = new AudioContext();
  let visual: number | undefined;
  let fade: number | undefined;
  signal.addEventListener(
    'abort',
    () => {
      window.clearTimeout(visual);
      window.clearTimeout(fade);
      void context.close();
    },
    { once: true },
  );
  await context.resume();
  if (signal.aborted) {
    return;
  }
  let time = context.currentTime;
  let beat = 0;
  // Schedule clicks on the audio clock. Skip a stalled interval without playing a burst.
  function schedule() {
    const now = context.currentTime;
    if (time > now + 0.08) {
      return;
    }
    time = Math.max(time, now);
    beat = (beat % beats) + 1;
    click({ context, time, accent: beat === 1 });
    visual = window.setTimeout(
      () => {
        onBeat(beat);
        fade = window.setTimeout(() => {
          onBeat(0);
        }, 120);
      },
      (time - now) * 1000,
    );
    time += 60 / tempo();
  }
  schedule();
  const timer = window.setInterval(schedule, 25);
  signal.addEventListener(
    'abort',
    () => {
      window.clearInterval(timer);
    },
    { once: true },
  );
}

export function Metronome(props: {
  tempo: number;
  meter: string;
  ref: React.Ref<() => void>;
  compact: boolean;
}) {
  const t = useTranslations('Songs');
  const { beats, meter } = practiceMeter(props.meter);
  const tempo = useRef(props.tempo);
  const [value, setValue] = useState(String(props.tempo));
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(0);
  const [failed, setFailed] = useState(false);
  const controller = useRef<AbortController>(null);

  function stop() {
    controller.current?.abort();
    setRunning(false);
    setBeat(0);
  }

  async function toggle() {
    if (running) {
      stop();
      return;
    }
    const next = new AbortController();
    controller.current = next;
    setFailed(false);
    setRunning(true);
    try {
      await startMetronome({
        signal: next.signal,
        beats,
        tempo: () => tempo.current,
        onBeat: setBeat,
      });
    } catch {
      if (!next.signal.aborted) {
        stop();
        setFailed(true);
      }
    }
  }

  useImperativeHandle(props.ref, () => toggle);
  useEffect(() => {
    function leave() {
      controller.current?.abort();
      setRunning(false);
      setBeat(0);
    }
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      controller.current?.abort();
    };
  }, []);

  const label = t('metronome');
  return (
    <>
      <div className="col-start-3 row-start-1 flex items-center gap-1">
        <Button
          className="size-11"
          size="icon"
          variant={running ? 'default' : 'ghost'}
          aria-pressed={running}
          aria-label={label}
          title={label}
          onClick={toggle}
        >
          {beat ? (
            <span data-numeric aria-hidden="true">
              {beat}
            </span>
          ) : (
            <MetronomeIcon aria-hidden="true" className="size-5" />
          )}
        </Button>
        <span className="text-caption text-subtle-foreground @max-md:sr-only">{t('tempo')}</span>
        <Input
          className="h-10 w-16 px-1 text-center tabular-nums"
          aria-label={t('tempo')}
          type="number"
          inputMode="numeric"
          min={minTempo}
          max={maxTempo}
          value={value}
          onChange={(event) => {
            const field = event.target;
            setValue(field.value);
            if (field.value && field.validity.valid) {
              tempo.current = field.valueAsNumber;
            }
          }}
          onBlur={() => {
            setValue(String(tempo.current));
          }}
        />
        <span
          className={cn(
            'px-1 text-caption text-subtle-foreground',
            props.compact && '@max-sm:sr-only',
          )}
        >
          {meter}
        </span>
      </div>
      {failed && (
        <p role="alert" className="col-span-full text-body-sm">
          {t('metronome_error')}
        </p>
      )}
    </>
  );
}
