import { Button } from '@sundae/ui-web/components/button';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import { Popover, PopoverTrigger, PopoverContent } from '@sundae/ui-web/components/popover';
import { Slider } from '@sundae/ui-web/components/slider';
import { Switch } from '@sundae/ui-web/components/switch';
import {
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  TimerIcon,
  RotateCcwIcon,
  ExternalLinkIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { duration } from './Model';
import type { Part } from './Model';

export type Loop = { start: number; end?: number };

function Metronome(props: { part: Part }) {
  const t = useTranslations('SongsLibrary');
  const { tempo, meter } = props.part.arrangement;
  const [bpm, setBpm] = useState(tempo);
  const [last, setLast] = useState(0);
  const [accent, setAccent] = useState(true);
  const [count, setCount] = useState(true);
  const [beat, setBeat] = useState<number>();
  const beats = Math.min(16, Math.max(1, Number(meter.split('/')[0]) || 4));
  const running = beat !== undefined;
  function pulse(i: number) {
    if (beat === undefined || beat % beats !== i) {
      return 'bg-border';
    }
    return accent && !i
      ? 'bg-primary ring-2 ring-primary ring-offset-2 ring-offset-popover'
      : 'bg-primary';
  }
  useEffect(() => {
    const id = running
      ? window.setInterval(() => {
          setBeat((value) => (value ?? 0) + 1);
        }, 60_000 / bpm)
      : undefined;
    return () => {
      window.clearInterval(id);
    };
  }, [bpm, running]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          aria-label={t('metronome')}
          variant="ghost"
          className={running ? 'bg-card text-primary' : ''}
        >
          <TimerIcon className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={t('metronome')} align="end">
        <h3 className="text-heading-3">
          {t('metronome')} · {meter}
        </h3>
        <div className="flex items-center justify-between gap-2">
          <Button
            size="icon"
            aria-label={t(running ? 'pause' : 'play')}
            onClick={() => {
              setBeat(running ? undefined : 0);
            }}
          >
            {running ? <PauseIcon /> : <PlayIcon />}
          </Button>
          <span className="text-heading-3 tabular-nums">{t('bpm', { tempo: bpm })}</span>
          <Button
            variant="outline"
            onClick={() => {
              const now = Date.now();
              if (now - last > 199 && now - last < 2001) {
                setBpm(Math.round(60_000 / (now - last)));
              }
              setLast(now);
            }}
          >
            {t('tap')}
          </Button>
        </div>
        <Slider
          min={30}
          max={300}
          value={[bpm]}
          aria-label={t('tempo')}
          onValueChange={([v]) => {
            setBpm(v ?? tempo);
          }}
        />
        <div className="flex items-center justify-around">
          {Array.from({ length: beats }, (_, i) => (
            <span key={i} className={`size-3 rounded-full ${pulse(i)}`} />
          ))}
        </div>
        {beat !== undefined && count && beat < beats && (
          <p>
            {t('count_in')} · {beats - beat}
          </p>
        )}
        <label className="flex items-center gap-2">
          <Switch checked={accent} onCheckedChange={setAccent} />
          {t('accent')}
        </label>
        <label className="flex items-center gap-2">
          <Switch checked={count} onCheckedChange={setCount} />
          {t('count_in')}
        </label>
        <Button
          variant="secondary"
          onClick={() => {
            setBpm(tempo);
            setBeat(undefined);
          }}
        >
          {t('reset')}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function LoopControls(props: { loop?: Loop; time: number; onChange: (value?: Loop) => void }) {
  const t = useTranslations('SongsLibrary');
  const { loop, time } = props;
  return (
    <div className="flex flex-wrap items-center gap-2 pb-1">
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          props.onChange({ start: time });
        }}
      >
        {t('start_loop')} {loop && duration(loop.start)}
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={!loop || time <= loop.start}
        onClick={() => {
          if (loop) {
            props.onChange({ ...loop, end: time });
          }
        }}
      >
        {t('end_loop')} {loop?.end && duration(loop.end)}
      </Button>
      <Button
        variant="link"
        size="sm"
        onClick={() => {
          props.onChange();
        }}
      >
        {t('clear_loop')}
      </Button>
    </div>
  );
}

function externalRecording(
  file: Part['song']['files'][number] | undefined,
): file is Part['song']['files'][number] & { url: string } {
  return file?.kind === 'link' && !!file.url?.match(/^https?:\/\//iu);
}

function recordings({ song, arrangement }: Part) {
  return song.files.filter(
    (file) =>
      (file.kind === 'audio' || file.kind === 'link') &&
      (!file.arrangementId || file.arrangementId === arrangement.id),
  );
}

export function Player(props: {
  part: Part;
  loops: Record<string, Loop | undefined>;
  onLoop: (id: string, loop?: Loop) => void;
  open?: boolean;
}) {
  const t = useTranslations('SongsLibrary');
  const { arrangement, song } = props.part;
  const takes = recordings(props.part);
  const [track, setTrack] = useState(0);
  const take = takes[track];
  const audio = take?.kind === 'audio';
  const label = take ? [take.name, take.key].filter(Boolean).join(' · ') : t('missing_audio');
  const id = `${song.id}/${arrangement.id}/${take?.id}`;
  const loop = props.loops[id];
  const [looping, setLooping] = useState(props.open ?? false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(props.open ? 42 : 0);
  const length = arrangement.seconds;
  useEffect(() => {
    const timer = playing
      ? window.setInterval(() => {
          setTime((value) => {
            if (loop?.end && value + 1 >= loop.end) {
              return loop.start;
            }
            return value >= length ? 0 : value + 1;
          });
        }, 1000)
      : undefined;
    return () => {
      window.clearInterval(timer);
    };
  }, [playing, loop, length]);
  return (
    <section
      aria-label={t('simulation')}
      className="sticky bottom-2 z-10 grid grid-cols-1 gap-1 rounded-lg bg-player px-3 py-2 shadow-raised dark:bg-card print:hidden"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 basis-36 max-sm:hidden">
          <p className="truncate text-heading-4 text-heading">
            {song.title} · {arrangement.name}
          </p>
          <p className="text-caption text-subtle-foreground">{label}</p>
        </div>
        {takes.length <= 1 && <span className="text-caption sm:hidden">{label}</span>}
        {takes.length > 1 && (
          <NativeSelect
            className="max-w-40 max-sm:max-w-52"
            aria-label={t('recording')}
            value={track}
            onChange={(e) => {
              setTrack(e.target.selectedIndex);
              setTime(0);
              setPlaying(false);
            }}
          >
            {takes.map((file, i) => (
              <option key={file.id} value={i}>
                {[file.name, file.key].filter(Boolean).join(' · ')}
              </option>
            ))}
          </NativeSelect>
        )}
        <div className="ms-auto flex items-center gap-1">
          {externalRecording(take) ? (
            <Button asChild variant="outline">
              <a href={take.url} target="_blank" rel="noreferrer">
                <ExternalLinkIcon />
                {t('open_link')}
              </a>
            </Button>
          ) : (
            take && (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t('replay')}
                  onClick={() => {
                    setTime(loop?.start ?? 0);
                  }}
                >
                  <RotateCcwIcon />
                </Button>
                <Button
                  size="icon"
                  className="rounded-full"
                  aria-label={t(playing ? 'pause' : 'play')}
                  onClick={() => {
                    setPlaying(!playing);
                  }}
                >
                  {playing ? <PauseIcon /> : <PlayIcon className="fill-current" />}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t('loop')}
                  className={loop ? 'bg-card text-primary' : ''}
                  aria-expanded={looping}
                  onClick={() => {
                    setLooping(!looping);
                  }}
                >
                  <RepeatIcon />
                </Button>
              </>
            )
          )}
          <Metronome part={props.part} />
        </div>
      </div>
      {audio && (
        <div className="flex items-center gap-3 text-caption tabular-nums">
          {duration(time)}
          <Slider
            className="flex-1"
            aria-label={t('seek')}
            min={0}
            max={length}
            value={[time]}
            onValueChange={([v]) => {
              setTime(v ?? 0);
            }}
          />
          {duration(length)}
        </div>
      )}
      {looping && audio && (
        <LoopControls
          loop={loop}
          time={time}
          onChange={(value) => {
            props.onLoop(id, value);
          }}
        />
      )}
    </section>
  );
}
