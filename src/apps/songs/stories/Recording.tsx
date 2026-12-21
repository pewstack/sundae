import { DownloadIcon, HeadphonesIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { Key } from '../src/Chart';
import type { Song } from '../src/contracts';
import { Recording } from '../src/ui/web/preview/Recording';
import peaks from './audio/peaks.json';
import { tracks } from './useSamples';

type GuideTrack = (typeof tracks)[number];

function RecordingFile(props: { track: GuideTrack; title: string }) {
  const t = useTranslations('SongStories');
  return (
    <a
      className="flex min-h-12 items-center gap-2 rounded-sm hover:bg-accent"
      href={props.track.url}
      download={`${props.title}.mp3`}
    >
      <HeadphonesIcon
        aria-hidden="true"
        className="size-8 shrink-0 rounded-sm bg-primary/5 p-2 text-primary"
      />
      <span className="grid flex-1 text-label">
        {t('guide_track')}
        <span className="text-caption font-normal text-subtle-foreground">
          {t('audio_file', { key: props.track.key })}
        </span>
      </span>
      <DownloadIcon aria-hidden="true" className="size-4 text-subtle-foreground" />
    </a>
  );
}

function SamplePlayer(props: { track: GuideTrack; name: string; performanceKey: Key }) {
  const t = useTranslations('SongStories');
  return (
    <Recording
      {...props}
      track={{ ...props.track, peaks: peaks[props.track.id] }}
      labels={{
        guide: t('guide_track'),
        error: t('audio_error'),
        mismatch: t('recording_mismatch', { key: props.track.key }),
        rewind: t('rewind'),
        play: t('play'),
        pause: t('pause'),
        forward: t('forward'),
        seek: t('seek'),
        loop: t('loop'),
        speed: (rate) => t('speed', { rate }),
        mute: t('mute'),
      }}
    />
  );
}

export function renderRecording(song: Song, performanceKey: Key) {
  const track = tracks.find((item) => item.id === song.id);
  if (!track) {
    return null;
  }
  return {
    chartFooter: (
      <div className="sticky -bottom-2.5 z-10 mt-auto -mb-2.5 bg-sheet pt-2 pb-2.5 print:hidden">
        <SamplePlayer track={track} name={song.arrangement} performanceKey={performanceKey} />
      </div>
    ),
    files: <RecordingFile track={track} title={song.title} />,
  };
}
