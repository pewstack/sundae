'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { SearchField } from '@sundae/design-system/components/search-field';
import { Spinner } from '@sundae/design-system/components/spinner';
import { WorkspaceColumns, WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { cn } from '@sundae/design-system/lib/utils';
import { ListMusicIcon, MusicIcon, PlusIcon, RefreshCwIcon } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { transposeChart } from '../../Chart';
import type { Key } from '../../Chart';
import type {
  Collection,
  Setlist,
  Song,
  SongEdit,
  SongsActions,
  SongsFailure,
  SongsNavigation,
  SongsSection,
} from '../../contracts';
import { editorTarget, initialFilters, libraryPage, selection } from '../../Library';
import { Cover } from './Chart';
import { Highlight, LibraryIndex } from './LibraryIndex';
import { SaveError, SaveErrorContext } from './SaveError';
import { AddSong, EntryActions, NewSet, SetPicker } from './Setlists';
import { CopyLink } from './SongActions';
import { SongDetail } from './SongDetail';
import { SongEditor } from './SongEditor';
import { useCollection } from './useCollection';

function SongList(
  props: SongsNavigation &
    ReturnType<typeof selection> & {
      canEdit: boolean;
      section: SongsSection;
      collection: Collection;
      onChoose: (id: string) => void;
      onSaveSet: (set: Setlist) => Promise<boolean>;
    },
) {
  const t = useTranslations('Songs');
  const { set, collection } = props;
  function search(value: string) {
    props.onNavigate({ search: value, archived: props.archived }, { replace: true });
  }
  const setlists = props.section === 'setlists';
  const empty = setlists && !set ? 'no_sets' : 'empty';
  return (
    <div
      className={cn(
        'grid min-w-0 content-start gap-3 print:hidden',
        props.selected && 'hidden @3xl:grid',
      )}
    >
      {set && (
        <SetPicker
          sets={collection.sets}
          current={set}
          onChange={(id) => {
            props.onNavigate({ set: id });
          }}
          onSave={props.canEdit ? props.onSaveSet : undefined}
        />
      )}
      {!setlists && (
        <SearchField label={t('search')} value={props.view.search ?? ''} onChange={search} />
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
                {set ? (
                  <span data-numeric className="text-caption">
                    {index + 1}
                  </span>
                ) : (
                  <Cover id={item.song.id} />
                )}
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="line-clamp-2 text-heading-4 text-foreground">
                    <Highlight text={item.song.title || t('untitled')} query={props.query} />
                  </span>
                  {item.snippet && (
                    <span className="line-clamp-2 text-body-sm font-normal">
                      <Highlight text={item.snippet} query={props.query} />
                    </span>
                  )}
                  <span className="line-clamp-1 text-caption font-normal">
                    {t('set_version', {
                      name: item.song.arrangement,
                      revision: item.song.revision,
                    })}
                  </span>
                </span>
                <Badge className="shrink-0 rounded-xs bg-sheet" variant="outline">
                  {item.key}
                </Badge>
              </Button>
              {set && props.canEdit && (
                <EntryActions
                  set={set}
                  index={index}
                  title={item.song.title}
                  library={collection.library}
                  history={collection.history}
                  onChange={props.onSaveSet}
                />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          {setlists ? <ListMusicIcon aria-hidden="true" /> : <MusicIcon aria-hidden="true" />}
          <h2 className="text-heading-3 text-foreground">
            {t(props.query ? 'no_results' : empty)}
          </h2>
          {props.query ? (
            <Button
              variant="outline"
              onClick={() => {
                search('');
              }}
            >
              {t('clear_search')}
            </Button>
          ) : (
            props.canEdit && !set && <p>{t(setlists ? 'set_hint' : 'draft_empty_hint')}</p>
          )}
        </Empty>
      )}
      {set && props.canEdit && (
        <AddSong
          set={set}
          library={collection.library}
          onSave={async (next) => {
            const saved = await props.onSaveSet(next);
            if (saved) {
              props.onNavigate({ set: next.id, song: next.entries.at(-1)?.id });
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
  samples?: Song[];
};

function WorkspaceActions(props: {
  workspace: WorkspaceProps;
  set?: Setlist;
  canEdit: boolean;
  library: Song[];
  onRefresh: () => void;
  onVerify: () => Promise<boolean>;
  onSaveSet: (set: Setlist) => Promise<boolean>;
  onSaveSong: (song: SongEdit) => Promise<boolean>;
}) {
  const t = useTranslations('Songs');
  const { workspace, set, canEdit, library } = props;
  const draft = workspace.section === 'drafts';
  const setlists = workspace.section === 'setlists';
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
      {set && workspace.getLink && (
        <CopyLink
          churchName={workspace.churchName}
          title={set.title}
          getLink={() => workspace.getLink?.({ set: set.id }) ?? ''}
          onVerify={props.onVerify}
        />
      )}
      {setlists && canEdit && <NewSet churchName={workspace.churchName} onSave={props.onSaveSet} />}
      {draft && (
        <SongEditor
          draft
          library={library}
          storageKey={workspace.storageKey}
          churchName={workspace.churchName}
          onSave={props.onSaveSong}
        />
      )}
    </div>
  );
}

function chartButton(id: string) {
  return document.querySelector<HTMLButtonElement>(`#${CSS.escape(id)}`);
}

// On phones each view hides the other. Wait for navigation to commit before moving focus.
function useChartFocus(songId?: string) {
  const target = useRef<{ id: string; parentId?: string }>(undefined);
  useLayoutEffect(() => {
    if (target.current) {
      const { id, parentId } = target.current;
      const next = parentId
        ? (chartButton(`arrangement-${id}`) ?? chartButton(`song-${parentId}`))
        : chartButton(`${songId ? 'back' : 'song'}-${id}`);
      next?.focus();
      target.current = undefined;
    }
  }, [songId]);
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
          badge={workspace.samples && <Badge variant="secondary">{t('prototype')}</Badge>}
          metadata={workspace.churchName}
          actions={props.actions}
        />
      )}
      {workspace.section === 'drafts' && (
        <p className="mt-3 text-body-sm text-subtle-foreground print:hidden">{t('private_hint')}</p>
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
          {t(props.error === 'unavailable' ? 'unavailable' : 'load_failed')}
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

export function SongsWorkspace(props: WorkspaceProps) {
  const t = useTranslations('Songs');
  const [filters, setFilters] = useState(initialFilters);
  const [previewId, setPreviewId] = useState<string>();
  const [detailsOpen, setDetailsOpen] = useState(true);
  const focusAfterNavigation = useChartFocus(props.view.song);
  const { data, error, refresh, save, verify, savePreferences, preferences } = useCollection(
    props.actions,
  );
  if (!data || !preferences) {
    return (
      <WorkspaceFrame workspace={props}>
        <LoadingSongs error={error} onRefresh={refresh} />
      </WorkspaceFrame>
    );
  }
  const { collection, canEdit } = data;
  const draft = props.section === 'drafts';
  const result = selection({ view: props.view, section: props.section, collection });
  const { set, archived } = result;
  const favorites = new Set(preferences.favorites);
  const page =
    props.section === 'library'
      ? libraryPage({ result, filters, favorites, previewId })
      : undefined;
  const { items, selected, active } = page ?? result;
  const library = collection.library.filter((song) => !song.archived);
  function choose(id: string) {
    if (page) {
      setFilters(page.filters);
    }
    focusAfterNavigation(id);
    props.onNavigate({ ...props.view, song: id, set: set?.id });
  }

  function select(id?: string) {
    if (!id && selected) {
      focusAfterNavigation(selected.id, page ? selected.song.songId : undefined);
      if (page) {
        setPreviewId(selected.id);
        setFilters({ ...page.filters, page: page.page });
      }
    }
    if (page && id) {
      focusAfterNavigation(id);
    }
    if (page && id && (!result.items.some((item) => item.id === id) || page.filters.key)) {
      setFilters({ ...page.filters, key: undefined });
      props.onNavigate({ song: id, archived }, { replace: true });
      return;
    }
    props.onNavigate({ ...props.view, song: id, set: set?.id }, { replace: true });
  }

  async function saveSong(song: SongEdit) {
    const saved = await save({ type: draft ? 'draft' : 'publish', song });
    if (saved) {
      setFilters(initialFilters);
      props.onNavigate({ song: song.id }, { replace: true });
    }
    return saved;
  }
  async function saveSet(next: Setlist) {
    const saved = await save({ type: 'set', set: next });
    if (
      saved &&
      (next.id !== set?.id || (selected && !next.entries.some((entry) => entry.id === selected.id)))
    ) {
      props.onNavigate({ set: next.id }, { replace: true });
    }
    return saved;
  }

  async function saveKey(key: Key) {
    if (!active) {
      return false;
    }
    if (set) {
      return await saveSet({
        ...set,
        entries: set.entries.map((entry) => (entry.id === active.id ? { ...entry, key } : entry)),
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
      <SaveErrorContext value={error}>
        <SongEditor
          key={target.song?.id}
          song={target.song}
          draft={draft}
          editDetails={props.view.editor === 'details'}
          library={library}
          storageKey={props.storageKey}
          churchName={props.churchName}
          onSave={saveSong}
          onBack={() => {
            props.onNavigate({ ...props.view, editor: undefined }, { replace: true });
          }}
        />
      </SaveErrorContext>
    );
  }

  return (
    <SaveErrorContext value={error}>
      <WorkspaceFrame
        workspace={props}
        selected={Boolean(selected)}
        unavailable={result.unavailable || (archived && !canEdit)}
        actions={
          <WorkspaceActions
            workspace={props}
            set={set}
            canEdit={canEdit}
            library={library}
            onRefresh={refresh}
            onVerify={verify}
            onSaveSet={saveSet}
            onSaveSong={saveSong}
          />
        }
      >
        <WorkspaceColumns
          className={cn(
            '@2xl:grid-cols-1 print:block',
            page
              ? 'min-h-0 flex-1 items-stretch gap-0 pt-0 @max-3xl:content-start @3xl:grid-cols-[clamp(16rem,23%,19.375rem)_minmax(0,1fr)] @3xl:grid-rows-[auto_minmax(0,1fr)] @5xl:-me-4 print:me-0'
              : active && '@3xl:grid-cols-[minmax(16rem,1fr)_minmax(0,1.8fr)]',
          )}
        >
          {page ? (
            <LibraryIndex
              page={page}
              newSong={
                <Button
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
              onChoose={choose}
              onRefresh={refresh}
              onBrowse={(next, view) => {
                setPreviewId(undefined);
                setFilters(next);
                props.onNavigate(
                  { search: view.search, archived: view.archived },
                  { replace: true },
                );
              }}
              onFavorite={(songId) => {
                const next = new Set(favorites);
                if (next.has(songId)) {
                  next.delete(songId);
                  if (page.filters.tab === 'favorites' && selected?.song.songId === songId) {
                    select();
                  }
                } else {
                  next.add(songId);
                }
                void savePreferences({ ...preferences, favorites: [...next] });
              }}
            />
          ) : (
            <SongList
              view={props.view}
              section={props.section}
              onNavigate={props.onNavigate}
              {...result}
              collection={collection}
              canEdit={canEdit || draft}
              onChoose={choose}
              onSaveSet={saveSet}
            />
          )}
          {active && (
            <div
              key={`${set?.id}:${active.id}:${active.song.revisionId}:${active.song.version}`}
              className={cn(
                page
                  ? 'min-w-0 @3xl:contents'
                  : 'min-w-0 @3xl:border-s @3xl:border-border @3xl:ps-7 print:border-0 print:ps-0',
                !selected && '@max-3xl:hidden print:block',
              )}
            >
              <SongDetail
                active={active}
                items={items}
                detailsOpen={detailsOpen}
                onToggleDetails={() => {
                  setDetailsOpen((open) => !open);
                }}
                sample={props.samples?.find((sample) => sample.id === active.song.id)}
                draft={draft}
                set={set}
                churchName={props.churchName}
                storageKey={props.storageKey}
                canEdit={canEdit}
                library={archived ? collection.library : library}
                sets={collection.sets}
                getSetEntryLink={props.getSetEntryLink}
                history={collection.history}
                preferences={preferences}
                onPreferences={savePreferences}
                onSelect={select}
                onSaveKey={saveKey}
                onSaveSong={saveSong}
                onEdit={(editor) => {
                  props.onNavigate({ ...props.view, song: active.song.id, editor });
                }}
                onSave={save}
                onVerify={verify}
                getLink={props.getLink}
              />
            </div>
          )}
        </WorkspaceColumns>
      </WorkspaceFrame>
    </SaveErrorContext>
  );
}
