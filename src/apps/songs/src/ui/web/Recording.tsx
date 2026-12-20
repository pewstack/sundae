import { Button } from '@sundae/design-system/components/button';
import { Slider } from '@sundae/design-system/components/slider';
import {
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  SkipBackIcon,
  SkipForwardIcon,
  TriangleAlertIcon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Key } from '../../Chart';
import peaks from './audio/peaks.json';
import { Cover } from './Chart';

export const tracks = new Map([
  ['morning', new URL('audio/morning.mp3', import.meta.url).href],
  ['peace', new URL('audio/peace.mp3', import.meta.url).href],
  ['river', new URL('audio/river.mp3', import.meta.url).href],
]);

// Each bundled recording has 72 measured amplitude samples.
const waveforms = new Map(Object.entries(peaks));

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function Recording(props: {
  id: string;
  name: string;
  originalKey: Key;
  performanceKey: Key;
}) {
  const t = useTranslations('Songs');
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loop, setLoop] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const different = props.performanceKey !== props.originalKey;

  function seek(next: number) {
    if (player.current && duration) {
      player.current.currentTime = Math.max(0, Math.min(next, duration));
      setPosition(player.current.currentTime);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-player px-2.5 py-2.5 text-heading print:hidden [&_button[data-variant=ghost]]:w-6 [&_button[data-variant=ghost]]:text-primary">
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- Instrumental guide only. The matching chord chart is alongside. */}
      <audio
        ref={player}
        src={tracks.get(props.id)}
        preload="metadata"
        loop={loop}
        muted={muted}
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration);
        }}
        onTimeUpdate={(event) => {
          setPosition(event.currentTarget.currentTime);
        }}
        onPlay={() => {
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
        }}
        onError={() => {
          setFailed(true);
        }}
      />
      <div className="flex min-w-0 items-center gap-2 @max-lg:flex-1 @lg:max-w-40">
        <Cover id={props.id} small />
        <div className="min-w-0">
          <p className="text-label">{t(failed ? 'audio_error' : 'guide_track')}</p>
          <p className="flex items-center gap-1 text-caption text-subtle-foreground">
            {different && <TriangleAlertIcon aria-hidden="true" className="size-4 text-warning" />}
            <span className="truncate">
              {different
                ? t('recording_mismatch', { key: props.originalKey })
                : [props.name, props.originalKey].join(' · ')}
            </span>
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1 @lg:ms-2 @lg:border-s @lg:border-timeline @lg:ps-2">
        <Button
          size="icon"
          variant="ghost"
          disabled={!duration}
          aria-label={t('rewind')}
          title={t('rewind')}
          onClick={() => {
            seek(position - 10);
          }}
        >
          <SkipBackIcon aria-hidden="true" className="size-3.5 fill-current" />
        </Button>
        <Button
          className="rounded-full"
          size="icon"
          disabled={failed}
          aria-label={t(playing ? 'pause' : 'play')}
          onClick={async () => {
            if (playing) {
              player.current?.pause();
            } else {
              try {
                await player.current?.play();
              } catch {
                setFailed(true);
              }
            }
          }}
        >
          {playing ? (
            <PauseIcon aria-hidden="true" className="fill-current" />
          ) : (
            <PlayIcon aria-hidden="true" className="fill-current" />
          )}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          disabled={!duration}
          aria-label={t('forward')}
          title={t('forward')}
          onClick={() => {
            seek(position + 10);
          }}
        >
          <SkipForwardIcon aria-hidden="true" className="size-3.5 fill-current" />
        </Button>
      </div>
      <div
        className="flex min-w-28 flex-1 items-center gap-2 text-caption text-subtle-foreground @max-lg:basis-full"
        data-numeric
      >
        {clock(position)}
        <div className="relative min-w-0 flex-1 rounded-xs focus-within:ring-2 focus-within:ring-ring">
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-between"
            aria-hidden="true"
          >
            {waveforms.get(props.id)?.map((height, index, samples) => (
              <span
                key={index}
                className="w-[0.7%] max-w-0.5 rounded-full bg-primary"
                style={{ height, opacity: index / samples.length <= position / duration ? 1 : 0.3 }}
              />
            ))}
          </div>
          <Slider
            className="cursor-pointer opacity-0"
            aria-label={t('seek')}
            aria-valuetext={clock(position)}
            max={duration || 1}
            step={0.1}
            value={[position]}
            disabled={!duration}
            onValueChange={([next]) => {
              if (next !== undefined) {
                seek(next);
              }
            }}
          />
        </div>
        {clock(duration)}
      </div>
      <div className="ms-auto flex items-center gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="aria-pressed:bg-brand-pine/15"
          aria-pressed={loop}
          aria-label={t('loop')}
          title={t('loop')}
          onClick={() => {
            setLoop(!loop);
          }}
        >
          <RepeatIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="min-w-8 text-caption-bold"
          aria-label={t('speed', { rate })}
          title={t('speed', { rate })}
          onClick={() => {
            const next = rate >= 1.5 ? 0.5 : rate + 0.25;
            if (player.current) {
              player.current.playbackRate = next;
              setRate(next);
            }
          }}
        >
          {rate}×
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-pressed={muted}
          aria-label={t('mute')}
          title={t('mute')}
          onClick={() => {
            setMuted(!muted);
          }}
        >
          {muted ? <VolumeXIcon aria-hidden="true" /> : <Volume2Icon aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}
