import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { SearchField } from '@sundae/design-system/components/search-field';
import { CopyPlusIcon, ListPlusIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { findSongs } from '../../Chart';
import type { Setlist, Song } from '../../contracts';
import { addToSet } from '../../Library';
import { maxDetailLength, maxSetEntries } from '../../Limits';
import { createSet } from '../../Rehearsal';
import { SaveError } from './SaveError';

export { EntryActions } from './EntryActions';

type SaveSet = (set: Setlist) => Promise<boolean>;

type SetAction =
  | { action: 'new'; churchName: string }
  | { action: 'rename' | 'duplicate'; set: Setlist };

function SetEditor(props: SetAction & { onSave: SaveSet }) {
  const t = useTranslations('Songs');
  const [title, setTitle] = useState('');
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const rename = props.action === 'rename';
  const label = rename ? t('rename_set') : t('duplicate_set');
  const Icon = rename ? PencilIcon : CopyPlusIcon;

  function show(next: boolean) {
    if (pending) {
      return;
    }
    if (next && props.action !== 'new') {
      const current = props.set.title;
      setTitle(
        rename
          ? current
          : t('set_copy_name', { title: current }).slice(0, maxDetailLength).toWellFormed(),
      );
    } else {
      setTitle('');
    }
    setOpen(next);
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = title.trim();
    if (pending || !name) {
      return;
    }
    setPending(true);
    const set =
      props.action === 'rename'
        ? { ...props.set, title: name }
        : createSet(name, props.action === 'duplicate' ? props.set : undefined);
    const saved = await props.onSave(set);
    setPending(false);
    if (saved) {
      setOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        {props.action === 'new' ? (
          <Button>
            <PlusIcon aria-hidden="true" />
            {t('new_set')}
          </Button>
        ) : (
          <Button size="icon" variant="ghost" className="size-11" aria-label={label} title={label}>
            <Icon aria-hidden="true" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{props.action === 'new' ? t('new_set') : label}</DialogTitle>
          <DialogDescription>
            {props.action === 'new' ? (
              <>
                {props.churchName} · {t('set_hint')}
              </>
            ) : (
              t(rename ? 'rename_set_hint' : 'duplicate_set_hint', { title: props.set.title })
            )}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" data-unsaved="true" onSubmit={submit}>
          <Field label={t('set_name')}>
            <Input
              required
              maxLength={maxDetailLength}
              disabled={pending}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </Field>
          <SaveError />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={pending}>
                {t('cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!title.trim()} loading={pending}>
              {props.action === 'new' ? t('create_set') : label}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NewSet(props: { churchName: string; onSave: SaveSet }) {
  return <SetEditor action="new" {...props} />;
}

export function SetPicker(props: {
  sets: Setlist[];
  current: Setlist;
  onChange: (id: string) => void;
  onSave?: SaveSet;
}) {
  const t = useTranslations('Songs');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center">
      <NativeSelect
        aria-label={t('setlist')}
        value={props.current.id}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      >
        {props.sets.map((set) => (
          <NativeSelectOption key={set.id} value={set.id}>
            {set.title}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {props.onSave && (
        <>
          <SetEditor action="rename" set={props.current} onSave={props.onSave} />
          <SetEditor action="duplicate" set={props.current} onSave={props.onSave} />
        </>
      )}
    </div>
  );
}

function SongPicker(props: {
  set: Setlist;
  library: Song[];
  pending?: string;
  onAdd: (song: Song) => void;
}) {
  const t = useTranslations('Songs');
  const [query, setQuery] = useState('');
  const available = props.library.filter((song) => !song.archived);
  const results = findSongs(available, query.trim());
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('add_song')}</DialogTitle>
        <DialogDescription>{t('add_song_hint', { title: props.set.title })}</DialogDescription>
      </DialogHeader>
      {available.length ? (
        <>
          <SearchField label={t('search')} value={query} onChange={setQuery} />
          <div className="grid max-h-[45dvh] min-w-0 content-start gap-1 overflow-y-auto p-1">
            {results.length ? (
              results.map(({ song, snippet }) => (
                <Button
                  key={song.id}
                  variant="ghost"
                  className="min-w-0 justify-start gap-3 p-3 text-start"
                  loading={props.pending === song.id}
                  disabled={Boolean(props.pending)}
                  onClick={() => {
                    props.onAdd(song);
                  }}
                >
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="text-heading-4 text-foreground">{song.title}</span>
                    <span className="text-body-sm font-normal">
                      {t('set_version', { name: song.arrangement, revision: song.revision })}
                    </span>
                    {snippet && <span className="line-clamp-2 text-caption">{snippet}</span>}
                  </span>
                  <Badge variant="outline" className="shrink-0">
                    {song.key}
                  </Badge>
                  <PlusIcon aria-hidden="true" />
                </Button>
              ))
            ) : (
              <output>{t('no_results')}</output>
            )}
          </div>
        </>
      ) : (
        <p>{t('set_library_empty')}</p>
      )}
      <SaveError />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline" disabled={Boolean(props.pending)}>
            {t('close')}
          </Button>
        </DialogClose>
      </DialogFooter>
    </>
  );
}

export function AddSong(props: { set: Setlist; library: Song[]; onSave: SaveSet }) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string>();
  if (props.set.entries.length >= maxSetEntries) {
    return <p className="text-body-sm">{t('set_full', { count: maxSetEntries })}</p>;
  }
  async function add(song: Song) {
    setPending(song.id);
    const saved = await props.onSave(addToSet(props.set, song));
    setPending(undefined);
    if (saved) {
      setOpen(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={pending ? undefined : setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full">
          <ListPlusIcon aria-hidden="true" />
          {t('add_song')}
        </Button>
      </DialogTrigger>
      <DialogContent data-private="">
        <SongPicker set={props.set} library={props.library} pending={pending} onAdd={add} />
      </DialogContent>
    </Dialog>
  );
}
