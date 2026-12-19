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
import { Input } from '@sundae/ui-web/components/input';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowLeftIcon,
  EllipsisIcon,
  MinusIcon,
  PlusIcon,
  RepeatIcon,
  Trash2Icon,
  MonitorPlayIcon,
  Share2Icon,
  PrinterIcon,
  ListMusicIcon,
  ChevronRightIcon,
  CheckCircle2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Cover } from './Browse';
import { concerns, duration, itemFrom, keys, partFor, sectionsOf, shift } from './Model';
import type { Setlist, SetItem, Song, Part } from './Model';

export function KeyField(props: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations('SongsLibrary');
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label={t('lower')}
        onClick={() => {
          props.onChange(shift(props.value, -1));
        }}
      >
        <MinusIcon />
      </Button>
      <NativeSelect
        aria-label={t('concert')}
        value={props.value}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      >
        {keys.map((key) => (
          <option key={key}>{key}</option>
        ))}
      </NativeSelect>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('raise')}
        onClick={() => {
          props.onChange(shift(props.value, 1));
        }}
      >
        <PlusIcon />
      </Button>
    </div>
  );
}

export function Warnings(props: { part: Part }) {
  const t = useTranslations('SongsLibrary');
  return (
    <>
      {concerns(props.part).map(({ label, file, key, required }, i) => (
        <span key={i} className="flex items-center gap-1 text-caption text-warning">
          <TriangleAlertIcon className="size-3.5 shrink-0" />
          {t(required ? 'required' : 'extra')} · {t(label, { file: file ?? '', key: key ?? '' })}
        </span>
      ))}
    </>
  );
}

export function SetOptions(props: {
  set: Setlist;
  song: Song;
  item: SetItem;
  onSave: (item: SetItem) => void;
  onClose: () => void;
}) {
  const t = useTranslations('SongsLibrary');
  const [item, setItem] = useState(props.item);
  const { arrangement } = item;
  const latest = props.song.arrangements.find((a) => a.id === arrangement.id) ?? arrangement;
  const revision = arrangement.revisions.at(-1);
  const order = sectionsOf(arrangement.source)
    .map((section) => section.name)
    .filter(Boolean);
  return (
    <Dialog open onOpenChange={props.onClose}>
      <DialogContent>
        <DialogTitle>
          {props.song.title} · {props.set.name}
        </DialogTitle>
        <DialogDescription>
          {t('scope', { set: props.set.name, key: item.concert })}
        </DialogDescription>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-label">
            {t('arrangement')}
            <NativeSelect
              value={arrangement.id}
              onChange={(e) => {
                const next = props.song.arrangements.find((a) => a.id === e.target.value);
                if (next) {
                  setItem({ ...item, arrangement: next, concert: next.key, sequence: undefined });
                }
              }}
            >
              {props.song.arrangements.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1 text-label">
            {t('revision')}
            <NativeSelect
              value={revision?.version}
              disabled={!revision}
              onChange={(e) => {
                const index = e.target.selectedIndex;
                const rev = latest.revisions[index];
                if (rev) {
                  setItem({
                    ...item,
                    sequence: undefined,
                    arrangement: {
                      ...latest,
                      key: rev.key,
                      source: rev.source,
                      revisions: latest.revisions.slice(0, index + 1),
                    },
                  });
                }
              }}
            >
              {latest.revisions.map((rev) => (
                <option key={rev.version} value={rev.version}>
                  v{rev.version} · {rev.date}
                </option>
              ))}
            </NativeSelect>
          </label>
        </div>
        <div className="grid gap-2">
          <p className="text-label">
            {t('concert')} · {t('saved_key')} {arrangement.key}
          </p>
          <KeyField
            value={item.concert}
            onChange={(concert) => {
              setItem({ ...item, concert });
            }}
          />
          <Warnings part={partFor(item, props.song)} />
        </div>
        {order.length > 0 && (
          <label className="grid gap-1 text-label">
            {t('sequence')}
            <Input
              value={item.sequence ?? order.join(', ')}
              onChange={(e) => {
                setItem({ ...item, sequence: e.target.value });
              }}
            />
            <span className="flex flex-wrap gap-1">
              {[...new Set(order)].map((name) => (
                <Button
                  variant="secondary"
                  size="sm"
                  key={name}
                  onClick={() => {
                    setItem({
                      ...item,
                      sequence: [item.sequence ?? order.join(', '), name]
                        .filter(Boolean)
                        .join(', '),
                    });
                  }}
                >
                  + {name}
                </Button>
              ))}
            </span>
          </label>
        )}
        <label className="grid gap-1 text-label">
          {t('cue')}
          <Input
            value={item.cue ?? ''}
            onChange={(e) => {
              setItem({ ...item, cue: e.target.value });
            }}
          />
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={props.onClose}>
            {t('cancel')}
          </Button>
          <Button
            onClick={() => {
              props.onSave(item);
            }}
          >
            {t('save_set')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Summary(props: { set: Setlist }) {
  const t = useTranslations('SongsLibrary');
  return (
    <span className="text-body-sm text-subtle-foreground">
      {t('count', { count: props.set.items.length })} ·{' '}
      {duration(props.set.items.reduce((time, item) => time + item.arrangement.seconds, 0))}
    </span>
  );
}

export function Sets(props: { sets: Setlist[]; onSelect: (set: Setlist) => void }) {
  const t = useTranslations('SongsLibrary');
  const [name, setName] = useState('');
  return (
    <div className="grid gap-6">
      <h1 className="text-heading-1 text-heading">{t('sets')}</h1>
      <div className="divide-y divide-border">
        {props.sets.map((set) => (
          <Button
            className="flex w-full justify-start gap-4 py-4 text-start"
            variant="ghost"
            key={set.id}
            onClick={() => {
              props.onSelect(set);
            }}
          >
            <ListMusicIcon className="size-11 rounded-sm bg-accent p-2 text-primary" />
            <span className="grid flex-1 gap-1">
              <span className="text-heading-3 text-heading">{set.name}</span>
              <Summary set={set} />
            </span>
            <ChevronRightIcon />
          </Button>
        ))}
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSelect({ id: crypto.randomUUID(), name: name.trim(), items: [] });
        }}
      >
        <label className="grid min-w-0 flex-1 basis-44 gap-1 text-label">
          {t('name')}
          <Input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </label>
        <Button disabled={!name.trim()} type="submit">
          <PlusIcon />
          {t('new_set')}
        </Button>
      </form>
    </div>
  );
}

export function RunningOrder(props: {
  set: Setlist;
  parts: Part[];
  songs: Song[];
  onChange: (set: Setlist) => void;
  onOpen: (index: number) => void;
  onAction: (screen: 'sets' | 'stage' | 'print' | 'share') => void;
}) {
  const t = useTranslations('SongsLibrary');
  const [edit, setEdit] = useState<SetItem>();
  const [add, setAdd] = useState(false);
  const { items } = props.set;
  const available = props.songs.filter((s) => !s.archived);
  function save(next: SetItem[]) {
    props.onChange({ ...props.set, items: next });
  }
  function move(index: number, to: number) {
    const next = [...items];
    const [item] = next.splice(index, 1);
    if (item) {
      next.splice(to, 0, item);
    }
    save(next);
  }
  const editing = props.songs.find((song) => song.id === edit?.songId);
  return (
    <div className="grid grid-cols-1 gap-5">
      <Button
        variant="link"
        className="w-fit p-0"
        onClick={() => {
          props.onAction('sets');
        }}
      >
        <ArrowLeftIcon />
        {t('sets')}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-heading-1 text-heading">{props.set.name}</h1>
          <Summary set={props.set} />
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              aria-label={t('share')}
              size="icon"
              onClick={() => {
                props.onAction('share');
              }}
            >
              <Share2Icon />
            </Button>
            <Button
              variant="outline"
              aria-label={t('print')}
              size="icon"
              onClick={() => {
                props.onAction('print');
              }}
            >
              <PrinterIcon />
            </Button>
            <Button
              variant="stage"
              onClick={() => {
                props.onAction('stage');
              }}
            >
              <MonitorPlayIcon />
              {t('stage')}
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-heading-3 text-heading">{t('order')}</h2>
        <Button
          onClick={() => {
            setAdd(!add);
          }}
          aria-expanded={add}
        >
          <PlusIcon />
          {t('add_song')}
        </Button>
      </div>
      {add && (
        <div className="grid gap-2 rounded-md bg-muted p-3">
          {available.map((song) => (
            <Button
              key={song.id}
              variant="outline"
              className="justify-start text-start"
              onClick={() => {
                const [a] = song.arrangements;
                if (a) {
                  save([...items, itemFrom(song, a)]);
                }
                setAdd(false);
              }}
            >
              <PlusIcon />
              {song.title}
            </Button>
          ))}
        </div>
      )}
      {!items.length && !add && (
        <p className="text-body-sm text-subtle-foreground">{t('empty_set')}</p>
      )}
      <ol className="divide-y divide-border border-y border-border">
        {items.map((item, index) => {
          const part = props.parts[index];
          if (!part) {
            return null;
          }
          const latest = part.song.arrangements.find((a) => a.id === item.arrangement.id);
          return (
            <li key={item.id} className="flex items-center gap-1 py-3 sm:gap-3">
              <button
                type="button"
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-start"
                onClick={() => {
                  props.onOpen(index);
                }}
              >
                <span className="text-caption text-subtle-foreground max-sm:hidden">
                  {index + 1}
                </span>
                <Cover song={part.song} />
                <span className="grid gap-1">
                  <span className="text-heading-3 text-heading">{part.song.title}</span>
                  <span className="text-body-sm text-subtle-foreground">
                    {item.arrangement.name} · v{item.arrangement.revisions.at(-1)?.version ?? 0} ·{' '}
                    {duration(item.arrangement.seconds)}
                  </span>
                  {item.cue && <span className="text-label italic">{item.cue}</span>}
                  {latest && latest.revisions.length > item.arrangement.revisions.length && (
                    <Badge>{t('update')}</Badge>
                  )}
                  <Warnings part={part} />
                </span>
              </button>
              <Button
                variant="outline"
                className="min-w-11"
                aria-label={`${t('configure')} · ${part.song.title} · ${item.concert}`}
                onClick={() => {
                  setEdit(item);
                }}
              >
                {item.concert}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('more', { title: part.song.title })}
                  >
                    <EllipsisIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem
                    onSelect={() => {
                      setEdit(item);
                    }}
                  >
                    {t('configure')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!index}
                    onSelect={() => {
                      move(index, index - 1);
                    }}
                  >
                    <ArrowUpIcon />
                    {t('up')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={index === items.length - 1}
                    onSelect={() => {
                      move(index, index + 1);
                    }}
                  >
                    <ArrowDownIcon />
                    {t('down')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      save([...items, { ...item, id: crypto.randomUUID() }]);
                    }}
                  >
                    <RepeatIcon />
                    {t('repeat')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      save(items.filter((row) => row.id !== item.id));
                    }}
                  >
                    <Trash2Icon />
                    {t('remove')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ol>
      {items.length > 0 && !props.parts.some((part) => concerns(part).length) && (
        <p className="flex items-center gap-2 text-label text-success">
          <CheckCircle2Icon className="size-4" />
          {t('ready')}
        </p>
      )}
      {edit && editing && (
        <SetOptions
          set={props.set}
          song={editing}
          item={edit}
          onClose={() => {
            setEdit(undefined);
          }}
          onSave={(changed) => {
            save(items.map((row) => (row.id === edit.id ? changed : row)));
            setEdit(undefined);
          }}
        />
      )}
    </div>
  );
}
