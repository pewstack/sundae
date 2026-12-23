import { parseKey, revisionKey } from '@sundae/app-songs/contracts';
import type { Song, SongSummary } from '@sundae/app-songs/contracts';
import {
  PerformanceChart,
  SongLookupContext,
  SongPicker,
  useRevision,
  useSongLookup,
  VersionSelect,
} from '@sundae/app-songs/ui/web';
import { Button } from '@sundae/design-system/components/button';
import { Dialog, DialogContent, DialogTrigger } from '@sundae/design-system/components/dialog';
import { ArrowUpRightIcon, ListMusicIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { MusicActions, OrderItem } from '../../contracts';
import { newItem, withoutChartDetails } from '../../Order';
import { SongHistoryPanel } from './HistoryWorkspace';
import { SequenceEditor } from './MusicFields';
import { useNestedPortalKey } from './useNestedPortalKey';

function withRevision(item: OrderItem, song: SongSummary): OrderItem {
  const key = revisionKey(parseKey(item.key) ?? song.key, song.key);
  return {
    ...(item.revisionId === song.revisionId ? item : withoutChartDetails(item)),
    kind: 'song',
    title: song.title,
    key,
    revisionId: song.revisionId,
  };
}

function VersionPreview(props: {
  item: OrderItem;
  current: Song;
  revisionId: string;
  onChange: (item: OrderItem) => void;
}) {
  const t = useTranslations('Planner');
  const selected = useRevision(props.current, props.revisionId);
  if (!selected) {
    return <output>{t(selected === null ? 'preview_unavailable' : 'loading')}</output>;
  }
  const preview = withRevision(props.item, selected);
  const pending = selected.revisionId !== props.current.revisionId;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-label text-primary">
          {t('arrangement_revision', {
            name: selected.arrangement,
            revision: selected.revision,
          })}{' '}
          · {preview.key}
        </p>
        {pending && (
          <Button
            variant="secondary"
            onClick={() => {
              props.onChange(preview);
            }}
          >
            {t('adopt_version')}
          </Button>
        )}
      </div>
      <section
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll the preview.
        tabIndex={0}
        aria-label={t('chart_preview')}
        className="max-h-[28dvh] overflow-y-auto p-1"
      >
        <PerformanceChart
          sequence={preview.sequence}
          song={selected}
          performanceKey={parseKey(preview.key) ?? selected.key}
          chords
        />
      </section>
    </>
  );
}

type ArrangementProps = {
  music: MusicActions;
  item: OrderItem;
  revisionId: string;
  songLink?: (arrangementId: string) => string;
  onChange: (item: OrderItem) => void;
  children: React.ReactNode;
};

function Arrangement(props: ArrangementProps) {
  const t = useTranslations('Planner');
  const [revisionId, setRevisionId] = useState(props.revisionId);
  const result = useSongLookup({ type: 'revision', revisionId: props.revisionId });
  const current =
    result?.type === 'revision' && result.song?.revisionId === props.revisionId
      ? result.song
      : undefined;
  return (
    <>
      {current ? (
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-label text-primary">
              {t('pinned_revision', { name: current.arrangement, revision: current.revision })}
            </span>
            {!current.archived && props.songLink && (
              <Button asChild variant="link" className="px-0">
                <a href={props.songLink(current.id)} target="_blank" rel="noopener noreferrer">
                  {t('open_song')}
                  <ArrowUpRightIcon aria-hidden="true" />
                  <span className="sr-only">{t('external_link')}</span>
                </a>
              </Button>
            )}
          </div>
          <details className="min-w-0">
            <summary className="min-h-control cursor-pointer content-center text-label text-primary">
              {t('review_chart')}
            </summary>
            <div className="grid min-w-0 gap-2 py-2">
              {!current.archived && (
                <VersionSelect
                  songId={current.songId}
                  revisionId={revisionId}
                  onChange={setRevisionId}
                />
              )}
              <VersionPreview
                item={props.item}
                current={current}
                revisionId={revisionId}
                onChange={props.onChange}
              />
              {props.music.history && (
                <SongHistoryPanel
                  key={current.songId}
                  songId={current.songId}
                  load={props.music.history}
                />
              )}
            </div>
          </details>
        </div>
      ) : (
        <output>{result === undefined ? t('loading') : t('preview_unavailable')}</output>
      )}
      {props.children}
      {current && (
        <SequenceEditor item={props.item} chart={current.chart} onChange={props.onChange} />
      )}
    </>
  );
}

function Lookup(props: { music: MusicActions; children: React.ReactNode }) {
  return (
    <SongLookupContext value={async (query) => await props.music.lookup(query).catch(() => null)}>
      {props.children}
    </SongLookupContext>
  );
}

export function SongArrangement(props: ArrangementProps) {
  return (
    <Lookup music={props.music}>
      <Arrangement key={props.revisionId} {...props} />
    </Lookup>
  );
}

export function LibrarySong(props: {
  music: MusicActions;
  item?: OrderItem;
  onChange: (item: OrderItem) => void;
}) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const portalKey = useNestedPortalKey();
  return (
    <Lookup music={props.music}>
      <Dialog key={portalKey} open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline">
            <ListMusicIcon aria-hidden="true" />
            {t('add_song')}
          </Button>
        </DialogTrigger>
        <DialogContent data-private="">
          <SongPicker
            hint={t('library_hint')}
            onAdd={(song) => {
              setOpen(false);
              props.onChange(withRevision(props.item ?? newItem(), song));
            }}
          />
        </DialogContent>
      </Dialog>
    </Lookup>
  );
}
