'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Spinner } from '@sundae/design-system/components/spinner';
import { WorkspaceColumns, WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { cn } from '@sundae/design-system/lib/utils';
import { ListMusicIcon, PlusIcon, RefreshCwIcon } from 'lucide-react';
import { useLayoutEffect, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'use-intl';
import { transposeChart } from '../../Chart';
import type { Key } from '../../Chart';
import type {
  Collection,
  CollectionDownloads,
  SessionHost,
  SongEdit,
  SongFiles,
  SongsActions,
  SongsFailure,
  SongsNavigation,
  SongsSection,
  SongsSnapshot,
  SongsView,
} from '../../contracts';
import { collectionSelection, editorTarget, initialFilters } from '../../Library';
import { AnnotationLayer } from './AnnotationLayer';
import { AddSong, CollectionPicker, EntryActions, NewCollection } from './Collections';
import { DownloadControls } from './DownloadControls';
import { updateDownloadedAnnotations } from './DownloadStore';
import { LibraryIndex } from './LibraryIndex';
import { RecordingContext } from './Practice';
import { SaveError, SaveErrorContext } from './SaveError';
import { CopyLink } from './SongActions';
import { SongDetail } from './SongDetail';
import { SongEditor } from './SongEditor';
import type { SongsActivity } from './SongsActivity';
import { SongsActivityContext, useSongsActivity } from './SongsActivity';
import { sharedSession } from './StageSession';
import { UsageDialog } from './UsageDialog';
import { SongLookupContext } from './useSongLookup';
import { useSongsSnapshot } from './useSongsSnapshot';

function CollectionSongList(
  props: SongsNavigation &
    ReturnType<typeof collectionSelection> & {
      canEdit: boolean;
      downloads?: CollectionDownloads;
      read: SongsActions['read'];
      snapshot: SongsSnapshot;
      onChoose: (id: string) => void;
      onClaim: (collection: Collection) => Promise<boolean>;
      onSaveCollection: (collection: Collection) => Promise<boolean>;
    },
) {
  const t = useTranslations('Songs');
  const { collection, snapshot } = props;
  const [claiming, startClaim] = useTransition();
  return (
    <div
      className={cn(
        'grid min-w-0 content-start gap-3 print:hidden',
        props.selected && 'hidden @3xl:grid',
      )}
    >
      {collection && (
        <CollectionPicker
          collections={snapshot.collections}
          current={collection}
          onChange={(id) => {
            props.onNavigate({ collection: id });
          }}
          onSave={props.canEdit ? props.onSaveCollection : undefined}
        />
      )}
      {collection && props.downloads && (
        <DownloadControls
          host={props.downloads}
          collection={collection}
          snapshot={snapshot}
          read={props.read}
        />
      )}
      {props.canEdit && collection?.canClaim && (
        <Alert>
          {t('claim_collection_hint')}
          <Button
            variant="outline"
            className="mt-2"
            loading={claiming}
            onClick={() => {
              startClaim(async () => {
                await props.onClaim(collection);
              });
            }}
          >
            {t('claim_collection')}
          </Button>
        </Alert>
      )}
      <output className="text-label text-subtle-foreground">
        {t('count', { count: props.count })}
      </output>
      {props.items.length ? (
        <ul className="grid gap-1">
          {props.items.map((item, index) => (
            <li className="flex min-w-0 items-center" key={item.id}>
              <Button
                id={`song-${item.id}`}
                variant="ghost"
                className="min-w-0 flex-1 justify-start gap-2.5 px-2 py-2 text-start aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                aria-pressed={props.active?.id === item.id}
                onClick={() => {
                  props.onChoose(item.id);
                }}
              >
                <span data-numeric className="text-caption">
                  {index + 1}
                </span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="line-clamp-2 text-heading-4 text-foreground">
                    {item.song.title}
                  </span>
                  {item.snippet && (
                    <span className="line-clamp-2 text-body-sm font-normal">{item.snippet}</span>
                  )}
                  <span className="line-clamp-1 text-caption font-normal">
                    {t('arrangement_revision', {
                      name: item.song.arrangement,
                      revision: item.song.revision,
                    })}
                    {item.sequence && <> · {t('custom_sequence')}</>}
                  </span>
                </span>
                <Badge className="shrink-0 rounded-xs bg-sheet" variant="outline">
                  {item.key}
                </Badge>
              </Button>
              {collection && props.canEdit && (
                <EntryActions
                  collection={collection}
                  index={index}
                  title={item.song.title}
                  song={item.song}
                  onChange={props.onSaveCollection}
                />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          <ListMusicIcon aria-hidden="true" />
          <h2 className="text-heading-3 text-foreground">
            {t(collection ? 'empty' : 'no_collections')}
          </h2>
          {props.canEdit && !collection && <p>{t('collection_hint')}</p>}
        </Empty>
      )}
      {collection && props.canEdit && (
        <AddSong
          collection={collection}
          onSave={async (next) => {
            const saved = await props.onSaveCollection(next);
            if (saved) {
              props.onNavigate({ collection: next.id, song: next.entries.at(-1)?.id });
            }
            return saved;
          }}
        />
      )}
    </div>
  );
}

type WorkspaceProps = SongsNavigation & {
  section: SongsSection;
  churchName: string;
  storageKey: string;
  actions: SongsActions;
  files?: SongFiles;
  session?: SessionHost;
  downloads?: CollectionDownloads;
  badge?: string;
  renderSongExtras?: React.ComponentProps<typeof SongDetail>['renderExtras'];
};

function WorkspaceActions(props: {
  workspace: WorkspaceProps;
  collection?: Collection;
  canEdit: boolean;
  onRefresh: () => void;
  onVerify: (collectionId: string) => Promise<boolean>;
  onSaveCollection: (collection: Collection) => Promise<boolean>;
}) {
  const t = useTranslations('Songs');
  const { workspace, collection, canEdit } = props;
  const inCollections = workspace.section === 'collections';
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('refresh')}
        title={t('refresh')}
        onClick={props.onRefresh}
      >
        <RefreshCwIcon aria-hidden="true" />
      </Button>
      {collection?.isPublic && workspace.getLink && (
        <CopyLink
          key={collection.id}
          churchName={workspace.churchName}
          title={collection.title}
          getLink={() => workspace.getLink?.({ collection: collection.id }) ?? ''}
          onVerify={async () => await props.onVerify(collection.id)}
        />
      )}
      {inCollections && canEdit && (
        <NewCollection churchName={workspace.churchName} onSave={props.onSaveCollection} />
      )}
    </div>
  );
}

function chartButton(id: string) {
  return document.querySelector<HTMLButtonElement>(`#${CSS.escape(id)}`);
}

// On phones each view hides the other. Wait for navigation to commit before moving focus.
function useChartFocus(loading: boolean, songId?: string) {
  const target = useRef<{ id: string; parentId?: string }>(undefined);
  useLayoutEffect(() => {
    if (!loading && target.current) {
      const { id, parentId } = target.current;
      const next = parentId
        ? (chartButton(`arrangement-${id}`) ?? chartButton(`song-${parentId}`))
        : chartButton(`${songId ? 'back' : 'song'}-${id}`);
      next?.focus();
      target.current = undefined;
    }
  }, [loading, songId]);
  return (id: string, parentId?: string) => {
    target.current = { id, parentId };
  };
}

export function SongsUnavailable() {
  const t = useTranslations('Songs');
  return <Alert variant="destructive">{t('unavailable')}</Alert>;
}

function WorkspaceFrame(props: {
  workspace: WorkspaceProps;
  selected?: boolean;
  unavailable?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations('Songs');
  const { workspace } = props;
  const library = workspace.section === 'library';
  return (
    <div
      data-private=""
      className={cn(
        '@container/workspace wrap-anywhere',
        library ? 'flex flex-col md:h-full print:block print:h-auto' : 'pb-8',
      )}
    >
      {library ? (
        <h1 className="sr-only">{t('library')}</h1>
      ) : (
        <WorkspacePageHeader
          className={cn('shrink-0 print:hidden', props.selected && '@max-3xl:hidden')}
          heading={t(workspace.section)}
          badge={workspace.badge && <Badge variant="secondary">{workspace.badge}</Badge>}
          metadata={workspace.churchName}
          actions={props.actions}
        />
      )}
      <SaveError />
      {props.unavailable ? (
        <Empty>
          <h2 className="text-heading-3 text-foreground">{t('missing_record')}</h2>
          <Button
            variant="outline"
            onClick={() => {
              workspace.onNavigate({}, { replace: true });
            }}
          >
            {t('back')}
          </Button>
        </Empty>
      ) : (
        props.children
      )}
    </div>
  );
}

function LoadingSongs(props: { error?: SongsFailure; onRefresh: () => void }) {
  const t = useTranslations('Songs');
  return (
    <div className="pt-4">
      {props.error ? (
        <Alert variant="destructive">
          {t(
            props.error === 'unavailable' || props.error === 'missing_record'
              ? props.error
              : 'load_failed',
          )}
          <Button className="w-fit" variant="outline" onClick={props.onRefresh}>
            {t('refresh')}
          </Button>
        </Alert>
      ) : (
        <output className="flex items-center gap-2 text-body-sm">
          <Spinner />
          {t('loading')}
        </output>
      )}
    </div>
  );
}

function SongsContext(props: {
  annotations?: SongsSnapshot['annotations'];
  downloads?: CollectionDownloads;
  lookup: SongsActions['lookup'];
  activity: SongsActivity;
  error?: SongsFailure;
  children: React.ReactNode;
}) {
  const { downloads } = props;
  return (
    <SongsActivityContext value={props.activity}>
      <SongLookupContext value={props.lookup}>
        <AnnotationLayer
          items={props.annotations}
          onSave={
            downloads &&
            (async (edit) => {
              const status = await downloads.saveAnnotation(downloads.scope, edit);
              if (status === 'ok') {
                await updateDownloadedAnnotations(downloads, edit).catch(() => null);
              }
              return status;
            })
          }
        >
          <RecordingContext value={downloads}>
            <SaveErrorContext value={props.error}>{props.children}</SaveErrorContext>
          </RecordingContext>
        </AnnotationLayer>
      </SongLookupContext>
    </SongsActivityContext>
  );
}

function workspaceSelection(options: {
  snapshot: SongsSnapshot;
  view: SongsView;
  loading: boolean;
  canEdit: boolean;
}) {
  const { snapshot, loading } = options;
  const { page } = snapshot;
  if (!page) {
    return collectionSelection(options);
  }
  const [chart] = snapshot.charts;
  const active = !loading && chart && page.active ? { ...page.active, song: chart } : undefined;
  return {
    collection: undefined,
    items: active ? [active] : [],
    active,
    selected: page.selected ? active : undefined,
    count: page.count,
    unavailable:
      !loading && (page.unavailable || (Boolean(options.view.archived) && !options.canEdit)),
  };
}

export function SongsWorkspace(props: WorkspaceProps) {
  const t = useTranslations('Songs');
  const { filters = initialFilters, previewId } = props.view;
  const [detailsOpen, setDetailsOpen] = useState(true);
  const { song: linkedId, search, archived, collection: collectionId } = props.view;
  const activity = useSongsActivity();
  const {
    data,
    error,
    loading,
    refresh,
    lookup,
    save,
    verify,
    verifyChart,
    revoke,
    savePreferences,
    preferences,
  } = useSongsSnapshot(
    props.actions,
    props.section === 'collections'
      ? { section: 'collections', collection: collectionId }
      : { section: 'library', song: linkedId, search, archived, filters, previewId },
    activity,
  );
  const focusAfterNavigation = useChartFocus(loading, linkedId);
  if (!data || !preferences) {
    return (
      <WorkspaceFrame workspace={props}>
        <LoadingSongs error={error} onRefresh={refresh} />
      </WorkspaceFrame>
    );
  }
  const { files, downloads } = props;
  const { snapshot, canEdit } = data;
  const { page } = snapshot;
  const result = workspaceSelection({ view: props.view, snapshot, loading, canEdit });
  const { collection, items, selected, active } = result;
  const favorites = new Set(preferences.favorites);
  function choose(id: string) {
    focusAfterNavigation(id);
    props.onNavigate({
      ...props.view,
      filters: page?.filters,
      previewId: undefined,
      song: id,
      collection: collection?.id,
    });
  }

  function select(id?: string) {
    if (!id && selected) {
      focusAfterNavigation(selected.id, page ? selected.song.songId : undefined);
    }
    if (page && id) {
      focusAfterNavigation(id);
    }
    if (
      page &&
      id &&
      (!page.items.some((item) =>
        page.arrangements[item.song.songId]?.some((row) => row.id === id),
      ) ||
        page.filters.key)
    ) {
      props.onNavigate(
        { song: id, archived, filters: { ...page.filters, key: undefined } },
        { replace: true },
      );
      return;
    }
    props.onNavigate(
      {
        ...props.view,
        filters: page?.filters,
        previewId: page && !id ? selected?.id : undefined,
        song: id,
        collection: collection?.id,
      },
      { replace: true },
    );
  }

  async function saveSong(song: SongEdit) {
    const saved = await save({ type: 'publish', song });
    if (saved) {
      props.onNavigate({ song: song.id }, { replace: true });
    }
    return saved;
  }
  async function saveCollection(next: Collection) {
    const saved = await save({ type: 'collection', collection: next });
    if (
      saved &&
      (next.id !== collection?.id ||
        (selected && !next.entries.some((entry) => entry.id === selected.id)))
    ) {
      props.onNavigate({ collection: next.id }, { replace: true });
    }
    return saved;
  }

  async function saveKey(key: Key) {
    if (!active) {
      return false;
    }
    if (collection) {
      return await saveCollection({
        ...collection,
        entries: collection.entries.map((entry) =>
          entry.id === active.id ? { ...entry, key } : entry,
        ),
      });
    }
    const { song } = active;
    return await saveSong({
      ...song,
      key,
      chart: transposeChart(song.chart, { from: song.key, to: key }),
    });
  }

  const target = editorTarget({
    section: props.section,
    view: props.view,
    canEdit,
    selected: selected?.song,
  });
  if (target) {
    return (
      <SongsContext lookup={lookup} activity={activity} error={error}>
        <SongEditor
          key={target.song?.id}
          song={target.song}
          editDetails={props.view.editor === 'details'}
          storageKey={props.storageKey}
          churchName={props.churchName}
          onSave={saveSong}
          onBack={() => {
            props.onNavigate({ ...props.view, editor: undefined }, { replace: true });
          }}
        />
      </SongsContext>
    );
  }

  return (
    <SongsContext
      lookup={lookup}
      activity={activity}
      error={error}
      downloads={downloads}
      annotations={snapshot.annotations}
    >
      <WorkspaceFrame
        workspace={props}
        selected={Boolean(selected)}
        unavailable={result.unavailable}
        actions={
          <WorkspaceActions
            workspace={props}
            collection={collection}
            canEdit={canEdit}
            onRefresh={refresh}
            onVerify={verify}
            onSaveCollection={saveCollection}
          />
        }
      >
        <WorkspaceColumns
          className={cn(
            '@2xl:grid-cols-1 print:block',
            page
              ? 'min-h-0 flex-1 items-stretch gap-0 pt-0 @max-3xl:content-start @3xl:grid-cols-[clamp(16rem,23%,19.375rem)_minmax(0,1fr)] @3xl:grid-rows-[auto_minmax(0,1fr)]'
              : active && '@3xl:grid-cols-[minmax(16rem,1fr)_minmax(0,1.8fr)]',
          )}
        >
          {page ? (
            <LibraryIndex
              loading={loading}
              page={loading ? { ...page, filters, selected: undefined } : page}
              newSong={
                <Button
                  id="songs-new"
                  size="icon"
                  aria-label={t('new_song')}
                  title={t('new_song')}
                  onClick={() => {
                    props.onNavigate({ ...props.view, editor: 'new' });
                  }}
                >
                  <PlusIcon aria-hidden="true" />
                </Button>
              }
              view={props.view}
              canEdit={canEdit}
              favorites={favorites}
              report={<UsageDialog onSave={save} exportUsage={props.actions.exportUsage} />}
              searches={preferences.searches}
              onPreference={async (edit) => await save({ type: 'preferences', edit })}
              onChoose={choose}
              onRefresh={refresh}
              onSearch={(text) => {
                props.onNavigate(
                  { search: text, archived, filters: { ...page.filters, page: 0 } },
                  { replace: true },
                );
              }}
              onBrowse={(next, view) => {
                props.onNavigate({ search: view.search, archived: view.archived, filters: next });
              }}
              onFavorite={(songId) => {
                const value = !favorites.has(songId);
                if (
                  !value &&
                  page.filters.tab === 'favorites' &&
                  selected?.song.songId === songId
                ) {
                  select();
                }
                void savePreferences({ setting: 'favorite', songId, value });
              }}
            />
          ) : (
            <CollectionSongList
              key={collection?.id}
              view={props.view}
              onNavigate={props.onNavigate}
              {...result}
              snapshot={snapshot}
              downloads={props.downloads}
              read={props.actions.read}
              canEdit={canEdit}
              onChoose={choose}
              onClaim={async (item) =>
                await save({
                  type: 'claimCollection',
                  collectionId: item.id,
                  version: item.version,
                })
              }
              onSaveCollection={saveCollection}
            />
          )}
          {loading && <LoadingSongs error={error} onRefresh={refresh} />}
          {active && (
            <div
              key={`${collection?.id}:${selected?.id}:${active.id}:${active.song.revisionId}:${active.song.version}`}
              className={cn(
                page
                  ? 'min-w-0 @3xl:contents'
                  : 'min-w-0 @3xl:border-s @3xl:border-border @3xl:ps-7 print:border-0 print:ps-0',
                !selected && '@max-3xl:hidden print:block',
              )}
            >
              <SongDetail
                active={active}
                session={sharedSession({ collection, send: props.session, canEdit, revoke })}
                items={items}
                detailsOpen={detailsOpen}
                onToggleDetails={() => {
                  setDetailsOpen((open) => !open);
                }}
                renderExtras={props.renderSongExtras}
                files={
                  files && {
                    getUrl: files.getUrl,
                    change: async (change) => {
                      const status = await files.change(change);
                      if (status === 'ok' || status === 'unavailable') {
                        refresh();
                      }
                      return status;
                    },
                  }
                }
                collection={collection}
                churchName={props.churchName}
                storageKey={props.storageKey}
                canEdit={canEdit}
                arrangements={snapshot.arrangements}
                collections={snapshot.collections}
                getCollectionEntryLink={props.getCollectionEntryLink}
                pinnedIds={snapshot.pinnedIds}
                preferences={preferences}
                onPreferences={savePreferences}
                onSelect={select}
                onSaveKey={saveKey}
                onSaveSong={saveSong}
                onEdit={(editor) => {
                  props.onNavigate({ ...props.view, song: active.song.id, editor });
                }}
                onSave={save}
                onVerifyChart={verifyChart}
                getLink={props.getLink}
              />
            </div>
          )}
        </WorkspaceColumns>
      </WorkspaceFrame>
    </SongsContext>
  );
}
