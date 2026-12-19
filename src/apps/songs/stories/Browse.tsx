import { Badge } from '@sundae/ui-web/components/badge';
import { Button } from '@sundae/ui-web/components/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@sundae/ui-web/components/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@sundae/ui-web/components/dropdown-menu';
import { Empty } from '@sundae/ui-web/components/empty';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import { SearchField } from '@sundae/ui-web/components/search-field';
import { Tabs, TabsTrigger, TabsList, TabsContent } from '@sundae/ui-web/components/tabs';
import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  FilePenLineIcon,
  ListPlusIcon,
  PlusIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
  StarIcon,
  UploadIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { plainLyrics } from './Model';
import type { Song, Arrangement } from './Model';

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function Highlight(props: { text: string; query: string }) {
  const match = normalize(props.text).indexOf(props.query);
  if (!props.query || match === -1) {
    return props.text;
  }
  const words = [...props.text.matchAll(/[\p{L}\p{N}]+/gu)];
  const prefix = normalize(props.text).slice(0, match);
  const first = words[prefix.split(' ').length - 1];
  if (!first) {
    return props.text;
  }
  const start = first.index + (prefix.split(' ').at(-1)?.length ?? 0);
  let end = start;
  while (
    end < props.text.length &&
    normalize(props.text.slice(start, end)).length < props.query.length
  ) {
    end += 1;
  }
  return (
    <>
      {props.text.slice(0, start)}
      <mark className="rounded-xs bg-accent text-accent-foreground">
        {props.text.slice(start, end)}
      </mark>
      {props.text.slice(end)}
    </>
  );
}

const fields = ['tag', 'artist', 'key', 'language'] as const;
const columns = ['song', 'arrangement', 'key', 'tempo'] as const;
const tabs = ['all', 'favorites', 'recent', 'drafts'] as const;
export const emptyFilters = {
  tag: '',
  artist: '',
  key: '',
  language: '',
  search: '',
  collection: '',
  tab: 'all',
};
type Filters = typeof emptyFilters & { sort?: Sort };

function matchSong(song: Song, filter: Filters) {
  if (
    (filter.artist && song.artist !== filter.artist) ||
    (filter.language && song.language !== filter.language) ||
    (filter.tag && !song.tags.includes(filter.tag)) ||
    (filter.collection && !song.collections.includes(filter.collection)) ||
    (filter.tab === 'favorites' && !song.favorite)
  ) {
    return [];
  }
  const query = normalize(filter.search);
  const common = [
    song.title,
    song.artist,
    song.writers,
    song.catalog,
    song.aliases,
    song.firstLine,
  ].find((value) => value && normalize(value).includes(query));
  const results = song.arrangements.flatMap((arrangement) => {
    if (
      (filter.key && filter.key !== arrangement.key) ||
      (filter.tab === 'drafts' && !arrangement.draft && arrangement.revisions.length)
    ) {
      return [];
    }
    const lyrics = plainLyrics(arrangement.draft ?? arrangement.source);
    const lyric =
      lyrics.split('\n').find((line) => normalize(line).includes(query)) ??
      (normalize(lyrics).includes(query) ? lyrics : undefined);
    const snippet = common ?? lyric;
    return query && !snippet
      ? []
      : [{ song, arrangement, snippet: query && snippet !== song.title ? snippet : undefined }];
  });
  return results.slice(0, 1);
}

export function Cover(props: { song: Song; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundImage: `url("${props.song.art}")` }}
      className={`shrink-0 rounded-sm bg-accent bg-cover bg-center ${props.large ? 'size-16 sm:size-20' : 'size-11'}`}
    />
  );
}

type Sort = { column: (typeof columns)[number]; direction: number };

function filteredSongs(options: {
  songs: Song[];
  filter: Filters;
  recent: string[];
  sort?: Sort;
  locale: string;
}) {
  const { songs, filter, recent, sort, locale } = options;
  const rows = songs
    .filter((song) => filter.tab !== 'recent' || recent.includes(song.id))
    .flatMap((song) => matchSong(song, filter));
  if (sort) {
    const value = (row: (typeof rows)[number]) =>
      ({
        song: row.song.title,
        arrangement: row.arrangement.name,
        key: row.arrangement.key,
        tempo: String(row.arrangement.tempo),
      })[sort.column];
    rows.sort(
      (a, b) => sort.direction * value(a).localeCompare(value(b), locale, { numeric: true }),
    );
  } else if (filter.tab === 'recent') {
    rows.sort((a, b) => recent.indexOf(a.song.id) - recent.indexOf(b.song.id));
  }
  return rows;
}

export function Browse(props: {
  songs: Song[];
  recent: string[];
  archived: boolean;
  filters: Filters;
  onFilter: (filter: Filters) => void;
  onOpen: (song: Song, arrangement: Arrangement, action?: 'edit' | 'details' | 'add') => void;
  onUpdate: (song: Song) => void;
  onDelete: (song: Song) => void;
  usedIn: (song: Song) => string[];
  onNew: () => void;
  onImport: () => void;
}) {
  const t = useTranslations('SongsLibrary');
  const locale = useLocale();
  const { sort } = props.filters;
  const [confirm, setConfirm] = useState<Song>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filter = props.filters;
  const query = normalize(filter.search);
  const count = fields.filter((field) => filter[field]).length;
  const songs = props.songs.filter((song) => Boolean(song.archived) === props.archived);
  const options = {
    tag: songs.flatMap((s) => s.tags),
    artist: songs.map((s) => s.artist),
    language: songs.map((s) => s.language),
    key: songs.flatMap((s) => s.arrangements.map((a) => a.key)),
  };
  const rows = filteredSongs({ songs, filter, recent: props.recent, sort, locale });
  const used = confirm ? props.usedIn(confirm) : [];
  const archiveLabel = props.archived ? t('delete') : t('archive');
  const list = (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <SearchField
          className="flex-1"
          label={t('search')}
          placeholder={t('search_short')}
          value={filter.search}
          onChange={(search) => {
            props.onFilter({ ...filter, search });
          }}
        />
        <Button
          variant="outline"
          aria-expanded={filtersOpen}
          onClick={() => {
            setFiltersOpen(!filtersOpen);
          }}
        >
          <SlidersHorizontalIcon />
          <span className="max-sm:sr-only">{t('filter')}</span>
          {count || null}
        </Button>
      </div>
      {(filtersOpen || count > 0) && (
        <div className="flex flex-wrap items-end gap-3 rounded-md bg-muted p-3">
          {filtersOpen &&
            fields.map((field) => (
              <label key={field} className="grid min-w-0 flex-1 basis-28 gap-1 text-label">
                {t(field)}
                <NativeSelect
                  value={filter[field]}
                  onChange={(event) => {
                    props.onFilter({ ...filter, [field]: event.target.value });
                  }}
                >
                  <option value="">{t('any')}</option>
                  {[...new Set(options[field])].filter(Boolean).map((option) => (
                    <option key={option} value={option}>
                      {field === 'language'
                        ? new Intl.DisplayNames(locale, { type: 'language' }).of(option)
                        : option}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            ))}
          {!filtersOpen &&
            fields
              .filter((field) => filter[field])
              .map((field) => <Badge key={field}>{filter[field]}</Badge>)}
          {count > 0 && (
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                props.onFilter(emptyFilters);
              }}
            >
              {t('clear_search')}
            </Button>
          )}
        </div>
      )}
      <div className="grid grid-cols-[1fr_21%_10%_12%_5.5rem] items-center border-b border-border text-start text-caption text-muted-foreground max-lg:hidden">
        {columns.map((column) => (
          <button
            type="button"
            className="flex min-h-9 cursor-pointer items-center gap-1 text-start hover:text-primary"
            key={column}
            aria-label={t('sort', { column: t(column) })}
            onClick={() => {
              props.onFilter({
                ...filter,
                sort: { column, direction: sort?.column === column ? -sort.direction : 1 },
              });
            }}
          >
            {t(column)}
            {sort?.column === column &&
              (sort.direction > 0 ? (
                <ArrowUpIcon className="size-3" />
              ) : (
                <ArrowDownIcon className="size-3" />
              ))}
          </button>
        ))}
        <output className="text-center">{t('count', { count: rows.length })}</output>
      </div>
      <output className="text-caption text-subtle-foreground lg:hidden">
        {t('count', { count: rows.length })}
      </output>
      {!rows.length && (
        <Empty>
          <SearchXIcon />
          <h2 className="text-heading-3">{t('no_results')}</h2>
          <Button
            variant="outline"
            onClick={() => {
              props.onFilter(emptyFilters);
            }}
          >
            {t('clear_search')}
          </Button>
        </Empty>
      )}
      <ul className="divide-y divide-border lg:-mt-3">
        {rows.map(({ song, arrangement, snippet }) => (
          <li
            key={song.id}
            className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center hover:bg-muted lg:grid-cols-[1fr_21%_10%_12%_2.75rem_2.75rem]"
          >
            <button
              type="button"
              data-song={song.id}
              className="col-span-1 grid min-h-18 cursor-pointer grid-cols-subgrid items-center py-3 text-start lg:col-span-4"
              onClick={() => {
                props.onOpen(song, arrangement);
              }}
            >
              <span className="flex items-center gap-3 pe-2">
                <Cover song={song} />
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-body-md leading-tight font-semibold text-heading">
                    <Highlight text={song.title} query={query} />
                  </span>
                  <span className="text-body-sm text-subtle-foreground">
                    {song.artist}
                    {(Boolean(arrangement.draft) || !arrangement.revisions.length) && (
                      <Badge variant="warning" className="ms-1">
                        {t(song.submitted ? 'submitted' : 'draft')}
                      </Badge>
                    )}
                  </span>
                  <span className="text-caption text-subtle-foreground lg:hidden">
                    {arrangement.name} · {arrangement.key} ·{' '}
                    {t('bpm', { tempo: arrangement.tempo })}
                  </span>
                  {snippet && (
                    <span className="text-caption text-subtle-foreground">
                      <Highlight text={snippet} query={query} />
                    </span>
                  )}
                </span>
              </span>
              <span className="pe-2 text-body-sm max-lg:hidden">
                {arrangement.name}{' '}
                {song.arrangements.length > 1 && (
                  <span className="text-caption text-muted-foreground">
                    +{song.arrangements.length - 1}
                  </span>
                )}
              </span>
              <Badge variant="outline" className="w-fit rounded-xs max-lg:hidden">
                {arrangement.key}
              </Badge>
              <span className="text-body-sm tabular-nums max-lg:hidden">
                {t('bpm', { tempo: arrangement.tempo })}
              </span>
            </button>
            <Button
              className="size-11 max-sm:hidden"
              variant="ghost"
              size="icon"
              aria-label={t('favorite', { title: song.title })}
              aria-pressed={Boolean(song.favorite)}
              onClick={() => {
                props.onUpdate({ ...song, favorite: !song.favorite });
              }}
            >
              <StarIcon className={song.favorite ? 'fill-current text-primary' : ''} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={t('more', { title: song.title })}
                >
                  <EllipsisIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {props.archived ? (
                  <DropdownMenuItem
                    onSelect={() => {
                      props.onUpdate({ ...song, archived: false });
                    }}
                  >
                    {t('restore')}
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuItem
                      className="sm:hidden"
                      onSelect={() => {
                        props.onUpdate({ ...song, favorite: !song.favorite });
                      }}
                    >
                      <StarIcon className={song.favorite ? 'fill-current text-primary' : ''} />
                      {t('favorite', { title: song.title })}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        props.onOpen(song, arrangement, 'add');
                      }}
                    >
                      <ListPlusIcon />
                      {t('add_to')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        props.onOpen(song, arrangement, 'edit');
                      }}
                    >
                      <FilePenLineIcon />
                      {t('edit')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        props.onOpen(song, arrangement, 'details');
                      }}
                    >
                      {t('details')}
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    setConfirm(song);
                  }}
                >
                  <ArchiveIcon />
                  {archiveLabel}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-heading-1 text-heading sm:text-[2.4rem]">
          {props.archived ? t('archive') : filter.collection || t('title')}
        </h1>
        {!props.archived && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={props.onImport}>
              <UploadIcon />
              {t('import')}
            </Button>
            <Button onClick={props.onNew}>
              <PlusIcon />
              {t('new_song')}
            </Button>
          </div>
        )}
      </div>
      {props.archived ? (
        list
      ) : (
        <Tabs
          value={filter.tab}
          onValueChange={(tab) => {
            props.onFilter({ ...filter, tab, sort: undefined });
          }}
        >
          <TabsList className="max-w-full flex-wrap gap-x-4 sm:gap-x-6" aria-label={t('browse')}>
            {tabs.map((tab) => (
              <TabsTrigger key={tab} value={tab}>
                {t(tab)}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((tab) => (
            <TabsContent key={tab} value={tab}>
              {tab === filter.tab && list}
            </TabsContent>
          ))}
        </Tabs>
      )}
      {confirm && (
        <Dialog
          open
          onOpenChange={() => {
            setConfirm(undefined);
          }}
        >
          <DialogContent>
            <DialogTitle>
              {archiveLabel} · {confirm.title}
            </DialogTitle>
            <DialogDescription>
              {props.archived && used.length
                ? t('in_sets', { sets: used.join(', ') })
                : t(props.archived ? 'delete_hint' : 'archive_hint')}
            </DialogDescription>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setConfirm(undefined);
                }}
              >
                {t('cancel')}
              </Button>
              <Button
                disabled={props.archived && Boolean(used.length)}
                variant={props.archived ? 'destructive' : 'default'}
                onClick={() => {
                  if (props.archived) {
                    props.onDelete(confirm);
                  } else {
                    props.onUpdate({ ...confirm, archived: true });
                  }
                  setConfirm(undefined);
                }}
              >
                {archiveLabel}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
