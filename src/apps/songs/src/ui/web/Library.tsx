'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { SearchField } from '@sundae/design-system/components/search-field';
import { WorkspaceColumns, WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { cn } from '@sundae/design-system/lib/utils';
import { MusicIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { findSongs, transposeChart } from '../../Chart';
import type { Key } from '../../Chart';
import type { SongsNavigation, SongsSection } from '../../contracts';
import { saveRecord, setSongs } from '../../Library';
import type { Setlist, Song } from '../../Library';
import { Cover } from './Chart';
import { AddSong, EntryActions, NewSet, SetPicker } from './Setlists';
import { SongDetail } from './SongDetail';
import { SongEditor } from './SongEditor';
import { useCollection } from './useCollection';

function Highlight(props: { text: string; query: string }) {
  const start = props.text.toLowerCase().indexOf(props.query);
  if (!props.query || start === -1) {
    return props.text;
  }
  const end = start + props.query.length;
  return (
    <>
      {props.text.slice(0, start)}
      <mark className="rounded-xs bg-honey-soft text-ink">{props.text.slice(start, end)}</mark>
      {props.text.slice(end)}
    </>
  );
}

function SongList(
  props: SongsNavigation &
    ReturnType<typeof selection> & {
      canEdit: boolean;
      sets: Setlist[];
      library: Song[];
      onSaveSet: (set: Setlist) => void;
    },
) {
  const t = useTranslations('Songs');
  function search(value: string) {
    props.onNavigate({ search: value }, { replace: true });
  }

  return (
    <div
      className={cn(
        'grid min-w-0 content-start gap-4 print:hidden',
        props.selected && 'hidden @3xl:grid',
      )}
    >
      {props.set ? (
        <SetPicker
          sets={props.sets}
          current={props.set}
          onChange={(id) => {
            props.onNavigate({ set: id });
          }}
        />
      ) : (
        <SearchField label={t('search')} value={props.view.search ?? ''} onChange={search} />
      )}
      <output className="text-label text-subtle-foreground">
        {t('count', { count: props.items.length })}
      </output>
      {props.active ? (
        <ul className="grid gap-1">
          {props.items.map((item, index) => (
            <li className="flex min-w-0 items-center" key={item.id}>
              <Button
                id={`song-${item.id}`}
                variant="ghost"
                className="min-w-0 flex-1 justify-start gap-2.5 px-2.5 py-2 text-start aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                aria-pressed={props.active?.id === item.id}
                onClick={() => {
                  props.onNavigate({ ...props.view, song: item.id, set: props.set?.id });
                }}
              >
                {props.set && (
                  <span data-numeric className="text-caption">
                    {index + 1}
                  </span>
                )}
                <Cover id={item.song.id} />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-heading-4 text-foreground">
                    <Highlight text={item.song.title} query={props.query} />
                  </span>
                  <span className="text-body-sm font-normal">
                    <Highlight text={item.snippet || item.song.arrangement} query={props.query} />
                  </span>
                </span>
                <Badge className="shrink-0 rounded-xs bg-sheet" variant="outline">
                  {item.key}
                </Badge>
              </Button>
              {props.set && props.canEdit && (
                <EntryActions
                  set={props.set}
                  index={index}
                  title={item.song.title}
                  onChange={props.onSaveSet}
                />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          <MusicIcon aria-hidden="true" />
          <h2 className="text-heading-3 text-foreground">
            {t(props.query ? 'no_results' : 'empty')}
          </h2>
          {props.query && (
            <Button
              variant="outline"
              onClick={() => {
                search('');
              }}
            >
              {t('clear_search')}
            </Button>
          )}
        </Empty>
      )}
      {props.set && props.canEdit && (
        <AddSong
          set={props.set}
          library={props.library}
          onSave={(next) => {
            props.onSaveSet(next);
            props.onNavigate({ set: next.id, song: next.entries.at(-1)?.id });
          }}
        />
      )}
    </div>
  );
}

function selection(options: {
  view: SongsNavigation['view'];
  section: SongsSection;
  sets: Setlist[];
  samples: Song[];
  songs: Song[];
}) {
  const { view, section, sets, samples, songs } = options;
  const set =
    section === 'setlists' ? (sets.find((item) => item.id === view.set) ?? sets[0]) : undefined;
  const query = view.search?.trim().toLowerCase() ?? '';
  const items = set
    ? setSongs(set, samples)
    : findSongs(songs, query).map(({ song, snippet }) => ({
        song,
        snippet,
        id: song.id,
        key: song.key,
      }));
  const selected = items.find((item) => item.id === view.song);
  const active = selected ?? items[0];

  return { set, items, selected, active, query };
}

export function SongsWorkspace(
  props: SongsNavigation & {
    section: SongsSection;
    canEdit: boolean;
    storageKey?: string;
  },
) {
  const t = useTranslations('Songs');
  const { library, drafts, sets, samples, changes, update, storageError } = useCollection(
    props.storageKey,
  );
  const draft = props.section === 'drafts';
  const canEdit = props.canEdit || draft;
  const result = selection({
    view: props.view,
    section: props.section,
    sets,
    samples,
    songs: draft ? drafts : library,
  });

  const { set, items, selected, active } = result;

  function saveSong(song: Song) {
    update(
      draft ? { drafts: saveRecord(drafts, song) } : { library: saveRecord(changes.library, song) },
    );
    props.onNavigate({ song: song.id }, { replace: true });
  }
  function saveSet(next: Setlist) {
    update({ sets: saveRecord(changes.sets, next) });
  }
  function saveKey(key: Key) {
    if (!active) {
      return;
    }
    if (set) {
      saveSet({
        ...set,
        entries: set.entries.map((entry) => (entry.id === active.id ? { ...entry, key } : entry)),
      });
      return;
    }
    const { song } = active;
    saveSong({
      ...song,
      key,
      revision: song.revision + 1,
      chart: transposeChart(song.chart, { from: song.key, to: key }),
    });
  }
  return (
    <div className="@container/workspace pb-8 wrap-anywhere">
      <WorkspacePageHeader
        className={cn('print:hidden', selected && '@max-3xl:hidden')}
        heading={t(props.section)}
        badge={<Badge variant="secondary">{t('prototype')}</Badge>}
        metadata={draft ? t('private_hint') : t('local_hint')}
        actions={
          canEdit &&
          (set ? (
            <NewSet
              onSave={(next) => {
                saveSet(next);
                props.onNavigate({ set: next.id });
              }}
            />
          ) : (
            <SongEditor draft={draft} onSave={saveSong} />
          ))
        }
      />
      {storageError && (
        <Alert variant="warning" className="mt-3 print:hidden">
          {t('storage_error')}
        </Alert>
      )}
      <WorkspaceColumns className="@2xl:grid-cols-1 @3xl:grid-cols-[minmax(16rem,1fr)_minmax(0,1.8fr)] print:block">
        <SongList
          view={props.view}
          onNavigate={props.onNavigate}
          {...result}
          sets={sets}
          library={library}
          canEdit={canEdit}
          onSaveSet={saveSet}
        />
        {active && (
          <div
            className={cn(
              'min-w-0 @3xl:border-s @3xl:border-border @3xl:ps-7 print:border-0 print:ps-0',
              !selected && 'hidden @3xl:block print:block',
            )}
          >
            <SongDetail
              key={`${set?.id}:${active.id}:${active.song.revision}`}
              active={active}
              items={items}
              sample={samples.find((sample) => sample.id === active.song.id)}
              draft={draft}
              set={set}
              onSelect={(id) => {
                props.onNavigate({ ...props.view, song: id, set: set?.id }, { replace: true });
              }}
              onSaveKey={canEdit ? saveKey : undefined}
              onEdit={canEdit && !set ? saveSong : undefined}
              onCopy={
                draft && props.canEdit
                  ? (copy) => {
                      update({ library: saveRecord(changes.library, copy) });
                    }
                  : undefined
              }
              getLink={draft ? undefined : props.getLink}
            />
          </div>
        )}
      </WorkspaceColumns>
    </div>
  );
}
