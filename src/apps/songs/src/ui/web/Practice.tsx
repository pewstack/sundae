import { Button } from '@sundae/design-system/components/button';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Spinner } from '@sundae/design-system/components/spinner';
import { PauseIcon, PlayIcon, RepeatIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import { createContext, use, useId, useImperativeHandle, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { matchingAttachments } from '../../Attachments';
import type { Key } from '../../Chart';
import type { ChartTarget, CollectionDownloads, Song } from '../../contracts';
import type { Download } from '../../Downloads';
import { passageKey, recordingTime, validPassage } from '../../Practice';
import { Metronome } from './Metronome';
import { useRecording } from './useRecording';

type Recordings = Pick<CollectionDownloads, 'scope' | 'file'> | Pick<Download, 'scope' | 'files'>;
export const RecordingContext = createContext<Recordings | undefined>(undefined);

export type PracticeActions = {
  togglePlayback: () => void;
  toggleMetronome: () => void;
};

function LoopEditor(props: { player: ReturnType<typeof useRecording> }) {
  const t = useTranslations('Songs');
  const { points, mark, save, duration, storageFailed, loop } = props.player;
  const valid = validPassage(points, duration);
  const hint = loop ? t('loop_saved') : t('loop_hint');
  return (
    <div className="col-span-full grid grid-cols-[1fr_1fr_auto_auto] items-center gap-1">
      {(['start', 'end'] as const).map((point) => {
        const value = points[point];
        const label = t(point === 'start' ? 'loop_start' : 'loop_end');
        const time = value === undefined ? '—' : recordingTime(value);
        return (
          <Button
            key={point}
            variant="outline"
            className="min-h-11 gap-1 px-1 text-caption tabular-nums"
            title={label}
            aria-label={`${label} · ${time}`}
            onClick={() => {
              mark(point);
            }}
          >
            {t(point === 'start' ? 'loop_a' : 'loop_b')} {time}
          </Button>
        );
      })}
      <Button
        className="size-11"
        size="icon"
        variant={loop ? 'secondary' : 'default'}
        title={t('loop_save')}
        aria-label={t('loop_save')}
        disabled={!valid}
        onClick={() => {
          if (valid) {
            save(points);
          }
        }}
      >
        <SaveIcon aria-hidden="true" />
      </Button>
      <Button
        className="size-11"
        size="icon"
        variant="ghost"
        title={t('loop_clear')}
        aria-label={t('loop_clear')}
        disabled={points.start === undefined && points.end === undefined}
        onClick={() => {
          save();
        }}
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
      <output className="col-span-full text-caption text-subtle-foreground">
        {storageFailed ? t('loop_error') : hint}
      </output>
    </div>
  );
}

function Recording(props: {
  ref: React.Ref<() => void>;
  storageKey: string;
  read: (signal: AbortSignal) => Promise<Blob>;
}) {
  const t = useTranslations('Songs');
  const player = useRecording(props);
  const { toggle, playing, duration, position, loop } = player;
  const [editing, setEditing] = useState(false);
  const id = useId();
  useImperativeHandle(props.ref, () => toggle);
  const label = t(playing ? 'pause_recording' : 'play_recording');
  const Icon = playing ? PauseIcon : PlayIcon;
  const progress = `${recordingTime(position)} / ${recordingTime(duration)}`;
  return (
    <>
      <Button
        className="size-11 rounded-full"
        size="icon"
        aria-label={label}
        title={label}
        onClick={toggle}
      >
        {playing && !duration ? <Spinner /> : <Icon aria-hidden="true" />}
      </Button>

      {player.failed && (
        <p role="alert" className="col-span-full text-body-sm">
          {t('playback_error')}
        </p>
      )}
      {duration > 0 && (
        <>
          <div className="col-span-full flex items-center gap-2">
            <input
              type="range"
              className="h-10 min-w-0 flex-1 cursor-pointer accent-primary"
              min={0}
              max={duration}
              step={0.1}
              value={position}
              aria-label={t('seek')}
              aria-valuetext={progress}
              onChange={(event) => {
                player.seek(event.target.valueAsNumber);
              }}
            />
            <span data-numeric className="text-caption">
              {progress}
            </span>
            <Button
              className="size-11"
              size="icon"
              variant={loop ? 'default' : 'ghost'}
              aria-expanded={editing}
              aria-controls={id}
              title={t(loop ? 'loop_active' : 'loop')}
              aria-label={t(loop ? 'loop_active' : 'loop')}
              onClick={() => {
                setEditing(!editing);
              }}
            >
              <RepeatIcon aria-hidden="true" />
            </Button>
          </div>
          <div id={id} hidden={!editing} className="col-span-full">
            <LoopEditor player={player} />
          </div>
        </>
      )}
    </>
  );
}

export function Practice(props: {
  song: Song;
  performanceKey: Key;
  pin?: ChartTarget['pin'];
  ref?: React.Ref<PracticeActions>;
}) {
  const t = useTranslations('Songs');
  const recordings = use(RecordingContext);
  const playback = useRef<() => void>(null);
  const metronome = useRef<() => void>(null);
  const [selected, setSelected] = useState<string>();
  const { song, performanceKey, pin } = props;
  const { matching, other } = matchingAttachments(song.attachments ?? [], performanceKey);
  const tracks = [...matching, ...other].filter(
    (item) =>
      item.source.kind === 'audio' &&
      recordings &&
      ('file' in recordings || recordings.files.has(item.id)),
  );
  const track = tracks.find((item) => item.id === selected) ?? tracks[0];

  useImperativeHandle(props.ref, () => ({
    togglePlayback: () => playback.current?.(),
    toggleMetronome: () => metronome.current?.(),
  }));

  return (
    <section
      aria-label={t('practice')}
      className="sticky top-0 z-10 grid min-w-0 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1 border-y border-border bg-background py-1 print:hidden"
    >
      {track && recordings ? (
        <>
          <Recording
            ref={playback}
            key={track.id}
            storageKey={passageKey(recordings.scope, track.id)}
            read={async (signal) => {
              if ('file' in recordings && track.source.kind === 'audio') {
                return await recordings.file({
                  key: track.source.objectKey,
                  chart: { revisionId: song.revisionId, pin },
                  signal,
                });
              }
              const file = 'files' in recordings && recordings.files.get(track.id);
              if (!file) {
                throw new Error('Missing recording');
              }
              return file;
            }}
          />
          <div className="col-start-2 row-start-1 min-w-0">
            <NativeSelect
              className="h-11 truncate ps-1.5 pe-6"
              value={track.id}
              aria-label={t('attachment_audio')}
              onChange={(event) => {
                setSelected(event.target.value);
              }}
            >
              {tracks.map((item) => (
                <NativeSelectOption key={item.id} value={item.id}>
                  {item.key ?? t('all_keys')} · {item.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </>
      ) : (
        <span className="col-span-2 text-label">{t('metronome')}</span>
      )}
      <Metronome compact={!!track} ref={metronome} tempo={song.tempo} meter={song.meter} />
    </section>
  );
}
