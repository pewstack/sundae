import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@sundae/design-system/components/popover';
import { SearchField } from '@sundae/design-system/components/search-field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArchiveIcon,
  ArrowUpDownIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LayersIcon,
  ListFilterIcon,
  RefreshCwIcon,
  StarIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { highlightRange, keys } from '../../Chart';
import type { LibraryFilters, SongSummary, SongsView } from '../../contracts';
import { initialFilters } from '../../Library';
import type { libraryPage } from '../../Library';
import { Cover } from './Chart';

function Highlight(props: { text: string; query: string }) {
  const match = highlightRange(props.text, props.query);
  if (!match) {
    return props.text;
  }
  const [start, end] = match;
  return (
    <>
      {props.text.slice(0, start)}
      <mark className="rounded-xs bg-honey-soft text-ink">{props.text.slice(start, end)}</mark>
      {props.text.slice(end)}
    </>
  );
}

type IndexProps = {
  page: ReturnType<typeof libraryPage>;
  loading: boolean;
  newSong: React.ReactNode;
  view: SongsView;
  canEdit: boolean;
  favorites: Set<string>;
  onFavorite: (songId: string) => void;
  onChoose: (id: string) => void;
  onRefresh: () => void;
  onSearch: (search: string) => void;
  onBrowse: (filters: LibraryFilters, view: SongsView) => void;
};

function LibrarySearch(props: IndexProps) {
  const t = useTranslations('Songs');
  const search = useRef<HTMLDivElement>(null);
  const { view } = props;
  const { filters } = props.page;
  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.defaultPrevented ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.closest('input, textarea, select')))
      ) {
        return;
      }
      const input = search.current?.querySelector('input');
      if (input?.getClientRects().length) {
        event.preventDefault();
        input.focus();
      }
    }
    document.addEventListener('keydown', focusSearch);
    return () => {
      document.removeEventListener('keydown', focusSearch);
    };
  }, []);
  const showArchive = props.canEdit && view.archived;
  const archive = (
    <Button
      variant={view.archived ? 'secondary' : 'ghost'}
      aria-pressed={Boolean(view.archived)}
      onClick={() => {
        props.onBrowse(initialFilters, { archived: !view.archived });
      }}
    >
      <ArchiveIcon aria-hidden="true" />
      {t('archived')}
    </Button>
  );
  return (
    <>
      <div className="flex items-center gap-1.5">
        <div ref={search} className="@container/search relative min-w-0 flex-1">
          <SearchField
            id="songs-search"
            className="[&_input]:border-border [&_input]:text-ellipsis @max-[11rem]/search:[&_input]:placeholder:text-caption @min-[13.5rem]/search:[&_input:placeholder-shown]:pe-8 [&_input:placeholder-shown::-webkit-search-cancel-button]:hidden"
            label={t('search')}
            placeholder={t('library_search')}
            value={view.search ?? ''}
            onChange={props.onSearch}
          />
          {!view.search && (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 rounded-xs border border-border bg-card px-1.5 font-sans text-caption text-subtle-foreground @max-[13.5rem]/search:hidden pointer-coarse:hidden"
            >
              /
            </kbd>
          )}
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              id="songs-filter"
              size="icon"
              variant={filters.key || view.archived ? 'secondary' : 'outline'}
              aria-label={t('filter')}
              title={t('filter')}
            >
              <ListFilterIcon aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" aria-label={t('filter')}>
            <Field label={t('original_key')}>
              <NativeSelect
                value={filters.key ?? ''}
                onChange={(event) => {
                  const key = keys.find((note) => note === event.target.value);
                  props.onBrowse({ ...filters, key, page: 0 }, view);
                }}
              >
                <NativeSelectOption value="">{t('all_keys')}</NativeSelectOption>
                {keys.map((note) => (
                  <NativeSelectOption key={note}>{note}</NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            {props.canEdit && <PopoverClose asChild>{archive}</PopoverClose>}
            <PopoverClose asChild>
              <Button variant="ghost" onClick={props.onRefresh}>
                <RefreshCwIcon aria-hidden="true" />
                {t('refresh')}
              </Button>
            </PopoverClose>
          </PopoverContent>
        </Popover>
        {props.canEdit && !view.archived && props.newSong}
      </div>
      {(Boolean(filters.key) || showArchive) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {filters.key && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                props.onBrowse({ ...filters, key: undefined, page: 0 }, view);
              }}
            >
              {t('key')} {filters.key} ×
            </Button>
          )}
          {showArchive && archive}
        </div>
      )}
    </>
  );
}

const tabs = ['all_songs', 'favorites', 'recent'] as const;

function TempoAndKey(props: { song: SongSummary }) {
  const t = useTranslations('Songs');
  return (
    <>
      <span data-numeric className="text-caption font-normal" title={t('tempo')}>
        {props.song.tempo}
      </span>
      <span className="flex w-10 shrink-0 justify-end">
        <Badge variant="outline" className="min-w-6 justify-center rounded-xs bg-sheet py-0.5">
          {props.song.key}
        </Badge>
      </span>
    </>
  );
}

function revealArrangements(list: HTMLUListElement | null) {
  list?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function ArrangementRows(props: {
  song: SongSummary;
  arrangements: SongSummary[];
  activeId?: string;
  onChoose: IndexProps['onChoose'];
}) {
  return (
    <ul
      ref={revealArrangements}
      id={`arrangements-${props.song.songId}`}
      aria-label={props.song.title}
      className="ms-3.5 pb-1.5 pointer-coarse:ms-5.5"
    >
      {props.arrangements.map((song) => {
        const active = props.activeId === song.id;
        return (
          <li
            key={song.id}
            className="relative ps-3.5 before:absolute before:inset-y-0 before:start-0 before:border-s before:border-primary/40 last:before:hidden"
          >
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute start-0 top-0 h-1/2 rounded-es-md border-s border-b border-primary/40',
                active ? 'w-3.5' : 'w-8',
              )}
            />
            <Button
              id={`arrangement-${song.id}`}
              variant="ghost"
              size="sm"
              aria-pressed={active}
              className="w-full justify-start gap-2 px-1.5 py-0.5 text-start -outline-offset-2 hover:bg-primary/5 aria-pressed:bg-sheet"
              onClick={() => {
                props.onChoose(song.id);
              }}
            >
              <CheckIcon
                aria-hidden="true"
                className={cn('size-3.5 text-primary', !active && 'invisible')}
              />
              <span
                className="min-w-0 flex-1 truncate font-normal text-foreground"
                title={song.arrangement}
              >
                {song.arrangement}
              </span>
              <TempoAndKey song={song} />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function LibraryRow(props: {
  item: IndexProps['page']['items'][number];
  arrangements: SongSummary[];
  active: boolean;
  selected: boolean;
  favorite: boolean;
  query: string;
  onFavorite: IndexProps['onFavorite'];
  onChoose: IndexProps['onChoose'];
}) {
  const t = useTranslations('Songs');
  const { song, snippet, id } = props.item;
  const [open, setOpen] = useState(props.selected);
  const multiple = props.arrangements.length > 1;
  const expanded = multiple && open;
  const byline = snippet || song.artist || (!multiple && song.arrangement);
  return (
    <li className={cn('min-w-0', props.active && 'bg-accent', expanded && 'rounded-sm')}>
      <div className={cn('flex items-center', !props.active && 'hover:bg-field')}>
        <Button
          size="icon"
          variant="ghost"
          className="w-7 text-muted-foreground/75 -outline-offset-2 hover:text-honey aria-pressed:text-honey [&[aria-pressed=true]_svg]:fill-cherry"
          aria-label={t('favorite')}
          aria-description={song.title}
          title={t('favorite')}
          aria-pressed={props.favorite}
          onClick={() => {
            props.onFavorite(song.songId);
          }}
        >
          <StarIcon aria-hidden="true" className="size-3.5" />
        </Button>
        <Button
          id={`song-${song.songId}`}
          variant="ghost"
          className="group min-h-10 min-w-0 flex-1 justify-start gap-2 rounded-none py-0.75 ps-0.5 pe-1.5 text-start -outline-offset-2 hover:bg-transparent"
          aria-pressed={multiple ? undefined : props.active}
          aria-current={multiple && props.active ? 'true' : undefined}
          aria-expanded={multiple ? expanded : undefined}
          aria-controls={expanded ? `arrangements-${song.songId}` : undefined}
          onClick={() => {
            if (multiple) {
              setOpen(!open);
            } else {
              props.onChoose(id);
            }
          }}
        >
          <span className="grid min-w-0 flex-1">
            <span
              className="truncate text-heading-4 leading-tight text-foreground"
              title={song.title}
            >
              <Highlight text={song.title} query={props.query} />
            </span>
            {byline && (
              <span
                className={cn(
                  'text-caption font-normal',
                  props.query ? 'line-clamp-2' : 'truncate',
                )}
              >
                <Highlight text={byline} query={props.query} />
              </span>
            )}
            <span className="sr-only">
              {multiple
                ? t('arrangements')
                : t('arrangement_revision', { name: song.arrangement, revision: song.revision })}
            </span>
          </span>
          {multiple ? (
            <span className="flex shrink-0 items-center gap-1 text-primary">
              <LayersIcon aria-hidden="true" />
              <Badge className="min-w-5 justify-center rounded-sm bg-primary/10 px-1 text-primary">
                {props.arrangements.length}
              </Badge>
              <ChevronRightIcon aria-hidden="true" className="ms-1 group-aria-expanded:rotate-90" />
            </span>
          ) : (
            <TempoAndKey song={song} />
          )}
        </Button>
      </div>
      {expanded && (
        <ArrangementRows
          song={song}
          arrangements={props.arrangements}
          activeId={props.active ? id : undefined}
          onChoose={props.onChoose}
        />
      )}
    </li>
  );
}

function LibraryRows(props: IndexProps) {
  const { page, view } = props;
  const query = view.search?.trim() ?? '';
  return (
    <ul className="divide-y divide-border/80 border-y border-border/80">
      {page.items.map((item) => (
        <LibraryRow
          key={item.song.songId}
          item={item}
          arrangements={page.arrangements[item.song.songId] ?? []}
          active={page.active?.id === item.id}
          selected={page.selected?.id === item.id}
          favorite={props.favorites.has(item.song.songId)}
          query={query}
          onFavorite={props.onFavorite}
          onChoose={props.onChoose}
        />
      ))}
    </ul>
  );
}

function EmptyLibrary(props: IndexProps) {
  const t = useTranslations('Songs');
  const { view } = props;
  const { filters } = props.page;
  const query = view.search?.trim() ?? '';
  const filtered = Boolean(query || filters.key);
  const empty = view.archived ? 'no_archive' : 'empty';
  const emptyTitle = filters.tab === 'favorites' ? 'no_favorites' : empty;
  return (
    <Empty className="max-w-sm self-center justify-self-center text-balance @3xl/workspace:row-span-2">
      <div className="mb-3 flex items-end -space-x-2" aria-hidden="true">
        <span className="-rotate-12">
          <Cover id="river" />
        </span>
        <span className="z-10 -translate-y-1.5">
          <Cover id="morning" />
        </span>
        <span className="rotate-12">
          <Cover id="peace" />
        </span>
      </div>
      <h2 className="text-heading-3 text-foreground">{t(filtered ? 'no_results' : emptyTitle)}</h2>
      {filtered ? (
        <Button
          variant="outline"
          onClick={() => {
            props.onBrowse(initialFilters, { archived: view.archived });
          }}
        >
          {t('clear_search')}
        </Button>
      ) : (
        props.canEdit && !view.archived && filters.tab !== 'favorites' && <p>{t('empty_hint')}</p>
      )}
    </Empty>
  );
}

function PageControls(props: IndexProps) {
  const t = useTranslations('Songs');
  const { page, view } = props;
  const { filters } = page;
  return (
    <div className="flex min-h-10 shrink-0 items-center border-t border-border ps-1 text-subtle-foreground">
      <output className="me-auto text-caption" data-numeric>
        {t('range', {
          start: page.start + 1,
          end: page.start + page.items.length,
          total: page.count,
        })}
      </output>
      {([-1, 1] as const).map((direction) => {
        const previous = direction === -1;
        const Icon = previous ? ChevronLeftIcon : ChevronRightIcon;
        return (
          <Button
            key={direction}
            id={previous ? 'songs-previous' : 'songs-next'}
            variant="ghost"
            size="icon"
            className="disabled:bg-transparent disabled:opacity-40"
            aria-label={t(previous ? 'previous_page' : 'next_page')}
            disabled={previous ? page.page === 0 : page.page === page.lastPage}
            onClick={() => {
              props.onBrowse({ ...filters, page: page.page + direction }, view);
            }}
          >
            <Icon aria-hidden="true" />
          </Button>
        );
      })}
    </div>
  );
}

export function LibraryIndex(props: IndexProps) {
  const t = useTranslations('Songs');
  const { view, page } = props;
  const { filters } = page;
  return (
    <>
      <div
        className={cn(
          'min-h-0 min-w-0 pt-3 @3xl/workspace:row-span-2 @3xl/workspace:flex @3xl/workspace:flex-col @3xl/workspace:border-e @3xl/workspace:border-border @3xl/workspace:pt-3.5 @3xl/workspace:pe-4 print:hidden',
          page.selected && '@max-3xl/workspace:hidden',
        )}
      >
        <LibrarySearch {...props} />
        <Tabs
          className="mt-1 min-h-0 flex-1 gap-1"
          value={filters.tab}
          onValueChange={(value) => {
            const tab = tabs.find((item) => item === value);
            if (tab) {
              props.onBrowse({ ...filters, tab, descending: false, page: 0 }, view);
            }
          }}
        >
          <div className="flex shrink-0 items-center justify-between gap-1">
            <TabsList aria-label={t('library')} className="min-w-0 gap-x-4">
              {tabs.map((tab) => (
                <TabsTrigger
                  key={tab}
                  name={`songs-${tab}`}
                  value={tab}
                  title={tab === 'recent' ? t('recent_hint') : undefined}
                >
                  {t(tab)}
                </TabsTrigger>
              ))}
            </TabsList>
            <Button
              id="songs-order"
              size="icon"
              variant="ghost"
              className="-me-1.5 aria-pressed:text-primary"
              aria-label={t('reverse_order')}
              aria-pressed={filters.descending}
              title={t('reverse_order')}
              onClick={() => {
                props.onBrowse({ ...filters, descending: !filters.descending, page: 0 }, view);
              }}
            >
              <ArrowUpDownIcon aria-hidden="true" />
            </Button>
          </div>
          <TabsContent
            key={`${filters.tab}-${page.page}`}
            aria-busy={props.loading}
            inert={props.loading}
            value={filters.tab}
            className="min-h-0 overflow-y-auto -outline-offset-2"
          >
            {page.count > 0 && <LibraryRows {...props} />}
          </TabsContent>
        </Tabs>
        {page.count > 0 && <PageControls {...props} />}
      </div>
      {!props.loading && !page.count && <EmptyLibrary {...props} />}
    </>
  );
}
