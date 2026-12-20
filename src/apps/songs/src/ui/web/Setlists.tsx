import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  ListPlusIcon,
  MinusCircleIcon,
  PlusIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { addToSet } from '../../Library';
import type { Setlist, Song } from '../../Library';

export function NewSet(props: { onSave: (set: Setlist) => void }) {
  const t = useTranslations('Songs');
  const [title, setTitle] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon aria-hidden="true" />
          {t('new_set')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t('new_set')}</DialogTitle>
        <DialogDescription>{t('set_hint')}</DialogDescription>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            props.onSave({ id: crypto.randomUUID(), title: title.trim(), entries: [] });
            setOpen(false);
            setTitle('');
          }}
        >
          <Field label={t('set_name')}>
            <Input
              required
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('cancel')}</Button>
            </DialogClose>
            <Button type="submit" disabled={!title.trim()}>
              {t('create_set')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddSong(props: { set: Setlist; library: Song[]; onSave: (set: Setlist) => void }) {
  const t = useTranslations('Songs');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-full">
          <ListPlusIcon aria-hidden="true" />
          {t('add_song')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {props.library.map((song) => (
          <DropdownMenuItem
            key={song.id}
            onSelect={() => {
              props.onSave(addToSet(props.set, song));
            }}
          >
            {song.title} <span className="ms-auto text-subtle-foreground">{song.key}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SetPicker(props: {
  sets: Setlist[];
  current: Setlist;
  onChange: (id: string) => void;
}) {
  const t = useTranslations('Songs');
  return (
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
  );
}

export function EntryActions(props: {
  title: string;
  index: number;
  set: Setlist;
  onChange: (set: Setlist) => void;
}) {
  const t = useTranslations('Songs');
  function move(direction: number) {
    const entries = [...props.set.entries];
    const [item] = entries.splice(props.index, 1);
    if (item && direction) {
      entries.splice(props.index + direction, 0, item);
    }
    props.onChange({ ...props.set, entries });
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={t('actions', { title: props.title })}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem
          disabled={props.index === 0}
          onSelect={() => {
            move(-1);
          }}
        >
          <ArrowUpIcon aria-hidden="true" />
          {t('move_up')}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={props.index === props.set.entries.length - 1}
          onSelect={() => {
            move(1);
          }}
        >
          <ArrowDownIcon aria-hidden="true" />
          {t('move_down')}
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => {
            move(0);
          }}
        >
          <MinusCircleIcon aria-hidden="true" />
          {t('remove')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
