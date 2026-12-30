import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import { useAppNavigation } from '@sundae/libs/navigation';
import {
  CheckIcon,
  ChevronRightIcon,
  FileMusicIcon,
  HistoryIcon,
  ListMusicIcon,
  ListPlusIcon,
  LockKeyholeIcon,
  PaperclipIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import { chartMetadata } from '../../ChartFile';
import type {
  Collection,
  Song,
  SongsChange,
  SongsNavigation,
  SongsSnapshot,
} from '../../contracts';
import { songAppearances } from '../../Library';
import { maxCollectionEntries } from '../../Limits';
import { ExportChart } from './PrintChart';
import { SaveError } from './SaveError';
import { EditSongButton, SongEditor } from './SongEditor';
import { UsageDialog } from './UsageDialog';
import { useSongLookup } from './useSongLookup';

type InspectorProps = Pick<SongsSnapshot, 'arrangements' | 'pinnedIds' | 'collections'> & {
  detailsId: string;
  detailsOpen: boolean;
  current: Song;
  canEdit: boolean;
  performanceKey: Song['key'];
  revisionId: string;
  song: Song | null | undefined;
  additionalFiles?: React.ReactNode;
  editor?: React.ComponentProps<typeof SongEditor>;
  onEdit: (editor: 'song' | 'details') => void;
  onSelect: (id: string) => void;
  onRevision: (id: string) => void;
  onVerify: () => Promise<boolean>;
  onSave: (change: SongsChange) => Promise<boolean>;
  getCollectionEntryLink?: SongsNavigation['getCollectionEntryLink'];
};

function CollectionLink(props: { href: string; className: string; children: React.ReactNode }) {
  const { Link } = useAppNavigation();
  return <Link {...props} />;
}

function KeyBadge(props: { children: string }) {
  return (
    <Badge variant="outline" className="min-w-6 shrink-0 justify-center rounded-xs bg-sheet py-0.5">
      {props.children}
    </Badge>
  );
}

function SongInformation(props: { song: Song; children?: React.ReactNode }) {
  const t = useTranslations('Songs');
  const { song } = props;
  const { duration, tags } = chartMetadata(song.chart);
  const fields = [
    ['artist', song.artist],
    ['language', song.language],
    ['original_key', song.key],
    ['meter', song.meter],
    ['duration', duration],
    ['ccli', song.ccli],
  ] as const;
  return (
    <section className="grid gap-3 py-4">
      <div className="flex items-center justify-between">
        <h3 className="text-heading-3 text-heading">{t('details')}</h3>
        {props.children}
      </div>
      <dl className="grid grid-cols-[36%_1fr] gap-x-2 gap-y-2 text-body-sm">
        {fields.map(
          ([name, value]) =>
            value && (
              <div className="contents" key={name}>
                <dt className="text-subtle-foreground">{t(name)}</dt>
                <dd className="whitespace-pre-line">{value}</dd>
              </div>
            ),
        )}
      </dl>
      {(song.credits || song.source) && (
        <details className="group">
          <summary className="flex min-h-target cursor-pointer list-none items-center gap-2 text-label [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon aria-hidden="true" className="size-4 group-open:rotate-90" />
            {t('credits_source')}
          </summary>
          {song.credits && <p className="whitespace-pre-line">{song.credits}</p>}
          {song.source && (
            <p className="whitespace-pre-line">
              {t('source')} · {song.source}
            </p>
          )}
        </details>
      )}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map((tag, index) => (
            <Badge
              key={tag}
              className={
                [
                  'rounded-xs bg-honey-soft text-ink',
                  'rounded-xs',
                  'rounded-xs bg-danger-soft text-foreground',
                ][index % 3]
              }
            >
              {tag}
            </Badge>
          ))}
        </div>
      )}
    </section>
  );
}

function AddToCollection(props: {
  song: Song;
  collections: Collection[];
  onSave: InspectorProps['onSave'];
}) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string>();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          title={t('add_to_collection')}
          aria-label={t('add_to_collection')}
        >
          <ListPlusIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t('add_to_collection')} data-private="">
        <h4 className="text-heading-4">{t('add_to_collection')}</h4>
        {props.collections.map((collection) => (
          <Button
            key={collection.id}
            variant="ghost"
            className="justify-start text-start"
            disabled={
              Boolean(pending) ||
              (collection.entryCount ?? collection.entries.length) >= maxCollectionEntries
            }
            loading={pending === collection.id}
            onClick={async () => {
              setPending(collection.id);
              if (
                await props.onSave({
                  type: 'appendEntry',
                  collectionId: collection.id,
                  version: collection.version,
                  revisionId: props.song.revisionId,
                })
              ) {
                setOpen(false);
              }
              setPending(undefined);
            }}
          >
            <span className="min-w-0 flex-1">{collection.title}</span>
            <span className="text-caption text-subtle-foreground">
              {t(collection.isPublic ? 'collection_public' : 'collection_private')}
            </span>
          </Button>
        ))}
        <SaveError />
      </PopoverContent>
    </Popover>
  );
}

function VersionHistory(
  props: Pick<InspectorProps, 'current' | 'revisionId' | 'song' | 'onRevision'>,
) {
  const t = useTranslations('Songs');
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const result = useSongLookup(
    open && props.current.revision > 1
      ? { type: 'versions', songId: props.current.songId, arrangementId: props.current.id }
      : undefined,
  );
  const earlier =
    result?.type === 'versions'
      ? result.versions.filter((item) => item.revision < props.current.revision)
      : [];
  const { song } = props;
  const published = song && (
    <p className="text-caption text-subtle-foreground">
      {format.dateTime(new Date(song.publishedAt), { dateStyle: 'medium' })}
      {song.publishedBy && <> · {song.publishedBy}</>}
    </p>
  );
  return (
    <div className="mt-auto border-t border-border py-3">
      <details
        className="group"
        onToggle={(event) => {
          setOpen(event.currentTarget.open);
        }}
      >
        <summary className="flex min-h-target cursor-pointer list-none items-center gap-2 text-label text-primary [&::-webkit-details-marker]:hidden">
          <HistoryIcon aria-hidden="true" className="size-4" />
          {t('history')}
          <ChevronRightIcon aria-hidden="true" className="ms-auto size-4 group-open:rotate-90" />
        </summary>
        <div className="grid min-w-0 gap-2 pt-2">
          {earlier.length ? (
            <NativeSelect
              aria-label={t('version')}
              value={props.revisionId}
              className="border-border bg-sheet"
              onChange={(event) => {
                props.onRevision(event.target.value);
              }}
            >
              {[props.current, ...earlier].map((revision) => (
                <NativeSelectOption key={revision.revisionId} value={revision.revisionId}>
                  {t('version_number', { number: revision.revision })} ·{' '}
                  {format.dateTime(new Date(revision.publishedAt))}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <p>{t(props.current.revision === 1 ? 'only_version' : 'loading')}</p>
          )}
          {published}
        </div>
      </details>
    </div>
  );
}

export function SongInspector(props: InspectorProps) {
  const t = useTranslations('Songs');
  const { song, current } = props;
  const { arrangements } = props;
  const appearances = songAppearances(props);
  const canAddToCollection = Boolean(props.editor) && props.collections.length > 0;
  return (
    <aside
      id={props.detailsId}
      hidden={!props.detailsOpen}
      aria-label={t('details')}
      className="flex min-h-0 min-w-0 flex-col border-border bg-player/70 px-4 text-body-sm @max-5xl/workspace:mt-5 @max-5xl/workspace:rounded-md @5xl/workspace:overflow-y-auto @5xl/workspace:border-s @6xl/workspace:px-5 print:hidden"
    >
      <div className="divide-y divide-border [&_button[data-size=icon]]:-me-1.5 [&_button[data-size=icon]]:text-primary">
        <section className="pt-3 pb-3">
          <div className="mb-1 flex min-h-8 items-center justify-between">
            <h3 className="text-heading-3 text-heading">{t('arrangements')}</h3>
            {props.editor && <SongEditor {...props.editor} addArrangement />}
          </div>
          {arrangements.map((item) => {
            const active = item.id === current.id;
            return (
              <Button
                key={item.id}
                variant="ghost"
                aria-pressed={active}
                className="min-h-9.5 w-full justify-start gap-2 px-1.5 text-start hover:bg-primary/5 aria-pressed:bg-primary/10"
                onClick={() => {
                  if (active) {
                    props.onRevision(current.revisionId);
                  } else {
                    props.onSelect(item.id);
                  }
                }}
              >
                <KeyBadge>{item.key}</KeyBadge>
                <span className="min-w-0 flex-1 text-foreground">{item.arrangement}</span>
                <span className="text-caption font-normal whitespace-nowrap" data-numeric>
                  {t('bpm', { tempo: item.tempo })}
                </span>
                <span className="text-caption font-normal">
                  {t('revision', { number: item.revision })}
                </span>
                {arrangements.length > 1 &&
                  (active ? (
                    <CheckIcon aria-hidden="true" className="text-primary" />
                  ) : (
                    <ChevronRightIcon aria-hidden="true" />
                  ))}
              </Button>
            );
          })}
        </section>
        {song && (
          <>
            <SongInformation song={song}>
              {props.editor && <EditSongButton details onEdit={props.onEdit} />}
            </SongInformation>
            <section className="py-2">
              <UsageDialog
                song={song}
                performanceKey={props.performanceKey}
                onSave={props.canEdit ? props.onSave : undefined}
              />
            </section>
            <section className="py-4">
              <h3 className="mb-3 flex items-center justify-between text-heading-3 text-heading">
                {t('files')}
                <PaperclipIcon aria-hidden="true" className="size-4 text-primary" />
              </h3>
              {props.additionalFiles}
              <ExportChart song={song} onVerify={props.onVerify}>
                <FileMusicIcon
                  aria-hidden="true"
                  className="size-8 rounded-sm bg-primary/5 p-2 text-primary"
                />
                <span className="grid flex-1 text-label text-foreground">
                  {t('source_file')}
                  <span className="text-caption font-normal text-subtle-foreground">
                    {t('chart_file', { key: song.key })}
                  </span>
                </span>
              </ExportChart>
            </section>
          </>
        )}
        <section className="py-4" hidden={!appearances.length && !canAddToCollection}>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-heading-3 text-heading">{t('in_collections')}</h3>
            {song && canAddToCollection && (
              <AddToCollection song={song} collections={props.collections} onSave={props.onSave} />
            )}
          </div>
          {appearances.length === 0 && (
            <p className="text-subtle-foreground">{t('not_in_collections')}</p>
          )}
          {appearances.map(({ collection, entry }) => {
            const href = props.getCollectionEntryLink?.(collection.id, entry.id);
            const className =
              'flex min-h-control items-center gap-2 rounded-sm text-foreground [&:any-link]:hover:bg-accent';
            const content = (
              <>
                {collection.isPublic ? (
                  <ListMusicIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-subtle-foreground"
                  />
                ) : (
                  <LockKeyholeIcon
                    aria-label={t('collection_private')}
                    className="size-4 shrink-0 text-subtle-foreground"
                  />
                )}
                <span className="flex-1">{collection.title}</span>
                <KeyBadge>{entry.key}</KeyBadge>
              </>
            );
            return href ? (
              <CollectionLink key={entry.id} href={href} className={className}>
                {content}
              </CollectionLink>
            ) : (
              <span className={className} key={entry.id}>
                {content}
              </span>
            );
          })}
        </section>
      </div>
      <VersionHistory {...props} />
    </aside>
  );
}
