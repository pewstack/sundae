import { Button } from '@sundae/design-system/components/button';
import { Slider } from '@sundae/design-system/components/slider';
import { PauseIcon, PlayIcon, TriangleAlertIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Key } from '../../Chart';

const tracks = new Map([
  ['morning', new URL('audio/morning.mp3', import.meta.url).href],
  ['peace', new URL('audio/peace.mp3', import.meta.url).href],
  ['river', new URL('audio/river.mp3', import.meta.url).href],
]);

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function Recording(props: { id: string; originalKey: Key; performanceKey: Key }) {
  const t = useTranslations('Songs');
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const different = props.performanceKey !== props.originalKey;

  return (
    <div className="flex flex-wrap items-center gap-x-3 rounded-md bg-player px-3 py-2 print:hidden">
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- Instrumental guide only. The matching chord chart is alongside. */}
      <audio
        ref={player}
        src={tracks.get(props.id)}
        preload="metadata"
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
      <Button
        className="size-11 rounded-full"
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
        {playing ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
      </Button>
      <span className="flex items-center gap-1 text-label">
        {different && <TriangleAlertIcon aria-hidden="true" className="size-4 text-warning" />}
        {failed
          ? t('audio_error')
          : t(different ? 'recording_mismatch' : 'recording', { key: props.originalKey })}
      </span>
      <Slider
        className="order-last min-w-20 flex-1 basis-full @sm:order-none @sm:basis-24"
        aria-label={t('seek')}
        aria-valuetext={clock(position)}
        max={duration || 1}
        step={0.1}
        value={[position]}
        disabled={!duration}
        onValueChange={([next]) => {
          if (player.current && next !== undefined) {
            player.current.currentTime = next;
            setPosition(next);
          }
        }}
      />
      <span data-numeric className="ms-auto text-caption text-subtle-foreground">
        {clock(position)} / {clock(duration)}
      </span>
    </div>
  );
}
