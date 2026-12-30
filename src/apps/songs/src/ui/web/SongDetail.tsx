import { Button } from '@sundae/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArrowLeftIcon,
  EllipsisIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  Settings2Icon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Key } from '../../Chart';
import { shapesFor, transposeChart } from '../../Chart';
import type {
  ChartTarget,
  Collection,
  PreferenceEdit,
  Preferences,
  Song,
  SongEdit,
  SongFiles,
  SongSummary,
  SongsChange,
  SongsNavigation,
} from '../../contracts';
import { AnnotationLayer } from './AnnotationLayer';
import { Cover } from './Chart';
import { PersonalControls } from './PersonalControls';
import { Practice } from './Practice';
import { ExportChart, PrintChart } from './PrintChart';
import { PrivateChart } from './PrivateChart';
import { ArchiveSong, CopyLink, Credits } from './SongActions';
import { SongAttachments } from './SongAttachments';
import { EditSongButton } from './SongEditor';
import type { SongEditor } from './SongEditor';
import { SongInspector } from './SongInspector';
import { Stage } from './Stage';
import type { StageItem } from './Stage';
import { useRevision } from './useSongLookup';

type DetailProps = {
  session?: React.ComponentProps<typeof Stage>['session'];
  active: StageItem;
  items: StageItem[];
  detailsOpen: boolean;
  onToggleDetails: () => void;
  collection?: Collection;
  canEdit: boolean;
  files?: SongFiles;
  renderExtras?: (
    song: Song,
    performanceKey: Key,
  ) => { chartFooter: React.ReactNode; files: React.ReactNode } | null;
  arrangements: SongSummary[];
  pinnedIds: string[];
  collections: Collection[];
  getCollectionEntryLink?: SongsNavigation['getCollectionEntryLink'];
  churchName: string;
  storageKey: string;
  preferences: Preferences;
  onPreferences: (edit: PreferenceEdit) => void;
  onSelect: (id?: string) => void;
  onSaveKey: (key: Key) => Promise<boolean>;
  onSave: (change: SongsChange) => Promise<boolean>;
  onSaveSong: (song: SongEdit) => Promise<boolean>;
  onEdit: (editor: 'song' | 'details') => void;
  onVerifyChart: (chart: ChartTarget) => Promise<boolean>;
  getLink?: SongsNavigation['getLink'];
};

function SongTools(
  props: DetailProps & {
    song: Song;
    onVerify: () => Promise<boolean>;
    detailsId: string;
    performanceKey: Key;
    editor?: React.ComponentProps<typeof SongEditor>;
  },
) {
  const t = useTranslations('Songs');
  const { song } = props;
  const { song: current, id } = props.active;
  const previous = song.revisionId !== current.revisionId;
  const inLibrary = !props.collection;
  const DetailsIcon = props.detailsOpen ? PanelRightCloseIcon : PanelRightOpenIcon;
  const detailsLabel = t(props.detailsOpen ? 'hide_details' : 'show_details');
  return (
    <div className="flex flex-wrap items-center gap-1 print:hidden">
      {props.editor && <EditSongButton onEdit={props.onEdit} />}
      {inLibrary && !previous && !song.archived && props.getLink && (
        <CopyLink
          churchName={props.churchName}
          title={song.title}
          onVerify={props.onVerify}
          getLink={() => props.getLink?.({ song: id }) ?? ''}
        />
      )}
      <PrintChart
        song={song}
        sequence={props.active.sequence}
        performanceKey={props.performanceKey}
        capo={props.preferences.capos[id] ?? 0}
        chords={props.preferences.chords}
        large={props.preferences.large}
        onVerify={props.onVerify}
      />
      {!inLibrary && <ExportChart song={song} onVerify={props.onVerify} />}
      {props.canEdit && inLibrary && !previous && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('actions', { title: song.title })}>
              <EllipsisIcon aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-fit p-1">
            <ArchiveSong
              song={song}
              onSave={props.onSave}
              onDone={() => {
                props.onSelect();
              }}
            />
          </PopoverContent>
        </Popover>
      )}
      {inLibrary && (
        <Button
          variant="ghost"
          size="icon"
          aria-controls={props.detailsId}
          aria-expanded={props.detailsOpen}
          aria-label={detailsLabel}
          title={detailsLabel}
          onClick={props.onToggleDetails}
        >
          <DetailsIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

function KeyPreview(props: {
  collection?: Collection;
  editable: boolean;
  saving: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  const t = useTranslations('Songs');
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <p className="min-w-0 flex-1 basis-44 text-body-sm">
        {props.editable && props.collection
          ? t('collection_key_hint', { title: props.collection.title })
          : t(props.editable ? 'preview_hint' : 'personal_hint')}
      </p>
      <Button variant="ghost" disabled={props.saving} onClick={props.onReset}>
        {t('reset')}
      </Button>
      {props.editable && (
        <Button loading={props.saving} onClick={props.onSave}>
          {t(props.collection ? 'save_collection_key' : 'save_key')}
        </Button>
      )}
    </div>
  );
}

function SongHeading(props: {
  song: Song;
  inLibrary: boolean;
  previous: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations('Songs');
  const format = useFormatter();
  const { song, inLibrary } = props;
  const title = song.title || t('untitled');
  const byline = [
    song.writer && t('written_by', { writer: song.writer }),
    props.previous && t('version_number', { number: song.revision }),
  ]
    .filter(Boolean)
    .join(' · ');
  const metadata = (
    <p className="mt-1 text-caption text-subtle-foreground print:text-black">
      {t('metadata', {
        name: song.arrangement,
        key: song.key,
        tempo: song.tempo,
        meter: song.meter,
        revision: song.revision,
      })}
    </p>
  );
  return (
    <div className="flex shrink-0 break-inside-avoid flex-wrap items-center gap-3">
      <div className={cn('hidden print:hidden', inLibrary ? '@min-[34rem]:block' : '@sm:block')}>
        <Cover id={song.songId} large={!inLibrary} illustrated={inLibrary} />
      </div>
      <div className="min-w-0 flex-1 basis-44">
        <h2
          title={title}
          className={cn(
            'text-heading print:text-black',
            inLibrary
              ? 'text-heading-1 @3xl/workspace:line-clamp-2 @3xl/workspace:@max-[30rem]:text-heading-2 print:line-clamp-none'
              : 'text-heading-2',
          )}
        >
          {title}
        </h2>
        {inLibrary && byline && (
          <p
            title={byline}
            className="mt-0.5 text-body-sm text-subtle-foreground @3xl/workspace:truncate @3xl/workspace:@max-[30rem]:text-caption print:hidden"
          >
            {byline}
          </p>
        )}
        {inLibrary && (
          <p className="text-caption text-subtle-foreground @3xl/workspace:hidden print:hidden">
            {t('arrangement_revision', { name: song.arrangement, revision: song.revision })}
          </p>
        )}
        <div className={inLibrary ? 'hidden print:block' : undefined}>
          {song.writer && (
            <p className="text-body-sm text-subtle-foreground print:text-black">{song.writer}</p>
          )}
          {metadata}
          <p className="text-caption text-subtle-foreground print:text-black">
            {format.dateTime(new Date(song.publishedAt), { dateStyle: 'medium' })}
            {song.publishedBy && <> · {song.publishedBy}</>}
          </p>
          {inLibrary && <Credits song={song} />}
        </div>
      </div>
      {props.children}
    </div>
  );
}

function DisplaySettings(
  props: Pick<DetailProps, 'preferences' | 'onPreferences'> & {
    id: string;
    inLibrary: boolean;
    performanceKey: Key;
    onPreview: (key: Key) => void;
    children: React.ReactNode;
  },
) {
  const t = useTranslations('Songs');
  const [settings, setSettings] = useState(false);
  const { id, inLibrary, performanceKey: key } = props;
  const capo = props.preferences.capos[id] ?? 0;
  const shapes = shapesFor(key, capo);
  return (
    <div
      className={cn(
        'grid shrink-0 gap-3',
        !inLibrary && 'rounded-md bg-muted p-3 @max-md:pt-1 print:bg-transparent print:p-0',
      )}
    >
      <Button
        className="min-h-11 justify-start px-0 py-0 @md:hidden print:hidden"
        variant="link"
        aria-expanded={settings}
        onClick={() => {
          setSettings(!settings);
        }}
      >
        <Settings2Icon aria-hidden="true" />
        {t('stage_settings')}
      </Button>
      <div className={cn(!settings && '@max-md:hidden', 'print:hidden')}>
        <PersonalControls
          id={id}
          performanceKey={key}
          onKey={props.onPreview}
          preferences={props.preferences}
          onPreferences={props.onPreferences}
          compact={inLibrary}
        >
          {inLibrary && capo > 0 && (
            <output className="ms-auto text-caption text-primary">
              {t('sounds_in', { shapes, key })}
            </output>
          )}
        </PersonalControls>
      </div>
      <output
        className={cn(
          'text-label text-primary print:text-black',
          inLibrary && '@md:hidden print:block',
        )}
      >
        {t('part', { shapes, capo, key })}
      </output>
      {props.children}
    </div>
  );
}

function chartSettings(
  props: DetailProps,
  options: { song: Song | null | undefined; preview?: Key },
) {
  const { song, preview } = options;
  const previous = song?.revisionId !== props.active.song.revisionId;
  const baseKey = previous && song ? song.key : props.active.key;
  const key = preview ?? baseKey;
  const editable =
    !!song && props.canEdit && !previous && (!song.archived || Boolean(props.collection));
  const editor =
    editable && !props.collection
      ? {
          song,
          storageKey: props.storageKey,
          churchName: props.churchName,
          onSave: props.onSaveSong,
        }
      : undefined;
  return { previous, baseKey, key, editable, editor };
}

function SongBack(props: Pick<DetailProps, 'collection' | 'onSelect'> & { id: string }) {
  const t = useTranslations('Songs');
  return (
    <Button
      id={`back-${props.id}`}
      variant="link"
      className="w-fit max-w-full px-0 @3xl/workspace:hidden print:hidden"
      onClick={() => {
        props.onSelect();
      }}
    >
      <ArrowLeftIcon aria-hidden="true" />
      {props.collection?.title ?? t('back')}
    </Button>
  );
}

function songExtras(
  props: DetailProps,
  options: { song: Song | null | undefined; key: Key; pin?: ChartTarget['pin']; stage: boolean },
) {
  const { song, key, pin } = options;
  const extras = song && props.renderExtras?.(song, key);
  const attachments = song && props.files && (
    <SongAttachments
      key={song.revisionId}
      song={song}
      files={props.files}
      performanceKey={key}
      canEdit={props.canEdit && !pin && !song.archived}
      pin={pin}
    />
  );
  return {
    practice: song && !options.stage && (
      <Practice key={`practice-${song.revisionId}`} song={song} performanceKey={key} pin={pin} />
    ),
    collectionFiles: pin && song?.attachments?.length ? attachments : null,
    files: (
      <>
        {attachments}
        {extras?.files}
      </>
    ),
    chartFooter: extras?.chartFooter,
  };
}

export function SongDetail(props: DetailProps) {
  const t = useTranslations('Songs');
  const { song: current, id } = props.active;
  const detailsId = useId();
  const [stage, setStage] = useState(false);
  const [revisionId, setRevisionId] = useState(current.revisionId);
  const [preview, setPreview] = useState<Key>();
  const [saving, setSaving] = useState(false);
  const { song, annotations } = useRevision(current, revisionId);
  const { previous, baseKey, key, editable, editor } = chartSettings(props, { song, preview });
  const pin = props.collection && { collectionId: props.collection.id, entryId: id };
  const extras = songExtras(props, { song, key, pin, stage });
  const { chords, large, capos } = props.preferences;
  const capo = capos[id] ?? 0;
  const shapes = shapesFor(key, capo);

  async function saveKey() {
    setSaving(true);
    if (await props.onSaveKey(key)) {
      setPreview(undefined);
    }
    setSaving(false);
  }

  async function verifyChart() {
    if (!song) {
      return false;
    }
    return await props.onVerifyChart({
      revisionId: song.revisionId,
      pin,
    });
  }

  const inLibrary = !props.collection;
  const tools = song && (
    <SongTools
      {...props}
      song={song}
      detailsId={detailsId}
      performanceKey={key}
      editor={editor}
      onVerify={verifyChart}
    />
  );
  const heading = (
    <>
      <SongBack id={id} collection={props.collection} onSelect={props.onSelect} />
      {song && (
        <SongHeading song={song} inLibrary={inLibrary} previous={previous}>
          <div className="flex flex-wrap items-center gap-1 print:hidden">
            {inLibrary && tools}
            <Stage
              open={stage}
              session={props.session}
              onOpenChange={setStage}
              key={JSON.stringify(props.active.sequence)}
              items={previous ? [{ id, song, key }] : props.items}
              selected={id}
              performanceKey={key}
              preferences={props.preferences}
              onPreferences={props.onPreferences}
              inCollection={Boolean(props.collection)}
              collectionId={props.collection?.id}
              files={props.files}
              onSelect={props.onSelect}
            />
          </div>
        </SongHeading>
      )}
    </>
  );
  const content = (
    <>
      {inLibrary && (
        <header className="@container min-w-0 border-b border-border py-2.5 @max-3xl/workspace:grid @max-3xl/workspace:gap-3 @3xl/workspace:flex @3xl/workspace:min-h-15 @3xl/workspace:flex-col @3xl/workspace:justify-center @3xl/workspace:py-1.5 @3xl/workspace:ps-5 @6xl/workspace:ps-6 print:border-0 print:p-0">
          {heading}
        </header>
      )}
      <div
        className={cn(
          inLibrary &&
            'min-h-0 min-w-0 @3xl/workspace:overflow-y-auto @5xl/workspace:grid @5xl/workspace:grid-rows-[minmax(0,1fr)] @5xl/workspace:overflow-visible print:block print:overflow-visible',
          inLibrary &&
            props.detailsOpen &&
            '@5xl/workspace:grid-cols-[minmax(0,1fr)_clamp(16rem,28.6%,19rem)]',
        )}
      >
        {song ? (
          <article
            className={cn(
              '@container min-w-0 print:block print:text-black',
              inLibrary
                ? 'flex min-h-0 flex-col gap-4 pt-4 pb-2.5 @3xl/workspace:ps-5 @5xl/workspace:overflow-y-auto @5xl/workspace:pe-5 @6xl/workspace:px-6 print:overflow-visible print:p-0'
                : 'grid content-start gap-3 @3xl/workspace:gap-4',
            )}
          >
            {!inLibrary && (
              <>
                {heading}
                <Credits song={song} />
                {tools}
              </>
            )}
            <DisplaySettings
              id={id}
              inLibrary={inLibrary}
              performanceKey={key}
              onPreview={setPreview}
              preferences={props.preferences}
              onPreferences={props.onPreferences}
            >
              {key !== baseKey && (
                <KeyPreview
                  collection={props.collection}
                  editable={editable}
                  saving={saving}
                  onSave={saveKey}
                  onReset={() => {
                    setPreview(undefined);
                  }}
                />
              )}
            </DisplaySettings>
            {extras.collectionFiles && (
              <section className="grid gap-1 border-y border-border py-2 print:hidden">
                <h3 className="text-heading-3 text-heading">{t('files')}</h3>
                {extras.collectionFiles}
              </section>
            )}
            {extras.practice}
            <PrivateChart
              key={song.revisionId}
              target={{ revisionId: song.revisionId, pin }}
              chart={transposeChart(song.chart, { from: song.key, to: shapes })}
              sequence={props.active.sequence}
              chords={chords}
              large={large}
              library={inLibrary}
            />
            {extras.chartFooter}
          </article>
        ) : (
          <output className="p-4 text-body-sm">
            {t(song === null ? 'missing_record' : 'loading')}
          </output>
        )}
        {inLibrary && (
          <SongInspector
            {...props}
            additionalFiles={extras.files}
            performanceKey={key}
            onVerify={verifyChart}
            detailsId={detailsId}
            song={song}
            revisionId={revisionId}
            current={current}
            onRevision={(next) => {
              setRevisionId(next);
              setPreview(undefined);
            }}
            editor={editor}
          />
        )}
      </div>
    </>
  );
  return annotations ? <AnnotationLayer items={annotations}>{content}</AnnotationLayer> : content;
}
