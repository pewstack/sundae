import { parseKey, revisionKey } from '@sundae/app-songs/contracts';
import type { Song, SongSummary } from '@sundae/app-songs/contracts';
import {
  KeySelect,
  PerformanceChart,
  SongLookupContext,
  SongPicker,
  useRevision,
  useSongLookup,
  VersionSelect,
} from '@sundae/app-songs/ui/web';
import { Button } from '@sundae/design-system/components/button';
import { Dialog, DialogContent, DialogTrigger } from '@sundae/design-system/components/dialog';
import { Label } from '@sundae/design-system/components/label';
import { ListMusicIcon, UnlinkIcon } from 'lucide-react';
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
      {!pending && (
        <SequenceEditor item={props.item} chart={selected.chart} onChange={props.onChange} />
      )}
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

function Preview(props: {
  history?: MusicActions['history'];
  item: OrderItem;
  revisionId: string;
  onChange: (item: OrderItem) => void;
}) {
  const t = useTranslations('Planner');
  const [revisionId, setRevisionId] = useState(props.revisionId);
  const result = useSongLookup({ type: 'revision', revisionId: props.revisionId });
  const current = result?.type === 'revision' ? result.song : undefined;
  if (!current) {
    return (
      <output className="basis-full">
        {result === undefined ? t('loading') : t('preview_unavailable')}
      </output>
    );
  }
  return (
    <div className="grid min-w-0 basis-full gap-2 border-y border-border py-3">
      {!current.archived && (
        <VersionSelect songId={current.songId} revisionId={revisionId} onChange={setRevisionId} />
      )}
      {props.history && (
        <SongHistoryPanel key={current.songId} songId={current.songId} load={props.history} />
      )}
      <VersionPreview
        item={props.item}
        current={current}
        revisionId={revisionId}
        onChange={props.onChange}
      />
    </div>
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
    <SongLookupContext
      value={async (query) => {
        try {
          return await props.music.lookup(query);
        } catch {
          return null;
        }
      }}
    >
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
      {props.item?.revisionId && (
        <Preview
          history={props.music.history}
          key={props.item.revisionId}
          item={props.item}
          revisionId={props.item.revisionId}
          onChange={props.onChange}
        />
      )}
    </SongLookupContext>
  );
}

export function SongFields(props: {
  item: OrderItem;
  music?: MusicActions;
  onChange: (item: OrderItem) => void;
}) {
  const t = useTranslations('Planner');
  const { item } = props;
  const key = item.revisionId && parseKey(item.key);
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-2 wrap-anywhere">
      {key && (
        <>
          <Label className="grid gap-1">
            {t('song_key')}
            <KeySelect
              label={t('song_key')}
              value={key}
              onChange={(value) => {
                props.onChange({ ...item, key: value });
              }}
            />
          </Label>
          <Button
            variant="ghost"
            onClick={() => {
              props.onChange({
                ...withoutChartDetails(item),
                revisionId: undefined,
              });
            }}
          >
            <UnlinkIcon aria-hidden="true" />
            {t('make_manual')}
          </Button>
        </>
      )}
      {props.music && <LibrarySong music={props.music} item={item} onChange={props.onChange} />}
    </div>
  );
}
