import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  HistoryIcon,
  MinusCircleIcon,
  Repeat1Icon,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Collection, CollectionEntry, Song } from '../../contracts';
import { maxCollectionEntries } from '../../Limits';
import { changeEntry, revisionKey } from '../../Rehearsal';
import { PerformanceChart } from './Chart';
import { SaveError } from './SaveError';
import { useRevision, useSongLookup } from './useSongLookup';

export function VersionSelect(props: {
  songId: string;
  revisionId: string;
  pending?: boolean;
  onChange: (revisionId: string) => void;
}) {
  const t = useTranslations('Songs');
  const versions = useSongLookup({ type: 'versions', songId: props.songId });
  const options = versions?.type === 'versions' ? versions.versions : [];
  return options.length > 1 ? (
    <Field label={t('arrangement_version')}>
      <NativeSelect
        value={props.revisionId}
        disabled={props.pending}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      >
        {options.map((song) => (
          <NativeSelectOption key={song.revisionId} value={song.revisionId}>
            {t('arrangement_revision', { name: song.arrangement, revision: song.revision })} ·{' '}
            {song.key}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  ) : (
    <p>{t(versions ? 'only_version' : 'loading')}</p>
  );
}

function VersionPicker(props: {
  entry: CollectionEntry;
  collection: Collection;
  song: Song;
  onSave: (revision: Song) => void;
  pending: boolean;
}) {
  const t = useTranslations('Songs');
  const format = useFormatter();
  const [revisionId, setRevisionId] = useState(props.entry.revisionId);
  const selected = useRevision(props.song, revisionId);
  const key = revisionKey(props.entry.key, selected?.key ?? props.entry.key);
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('change_version')}</DialogTitle>
        <DialogDescription>
          {t(key === props.entry.key ? 'collection_version_hint' : 'collection_mode_hint', {
            title: props.collection.title,
            key,
          })}
        </DialogDescription>
      </DialogHeader>
      <VersionSelect
        songId={props.song.songId}
        revisionId={revisionId}
        pending={props.pending}
        onChange={setRevisionId}
      />
      {selected && (
        <div className="grid min-w-0 gap-3">
          <div>
            <h3 className="text-heading-4">{selected.title}</h3>
            <p className="text-caption text-subtle-foreground">
              {t('arrangement_revision', {
                name: selected.arrangement,
                revision: selected.revision,
              })}
              {selected.publishedAt && (
                <> · {format.dateTime(new Date(selected.publishedAt), { dateStyle: 'medium' })}</>
              )}
              {selected.publishedBy && <> · {selected.publishedBy}</>}
            </p>
          </div>
          <section
            key={selected.revisionId}
            className="max-h-[34dvh] overflow-y-auto"
            aria-label={t('chart')}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll the preview.
            tabIndex={0}
          >
            <PerformanceChart song={selected} performanceKey={key} chords />
          </section>
        </div>
      )}
      <SaveError />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline" disabled={props.pending}>
            {t('cancel')}
          </Button>
        </DialogClose>
        <Button
          disabled={!selected || revisionId === props.entry.revisionId}
          loading={props.pending}
          onClick={() => {
            if (selected) {
              props.onSave(selected);
            }
          }}
        >
          {t('apply_version')}
        </Button>
      </DialogFooter>
    </>
  );
}

export function EntryActions(props: {
  title: string;
  index: number;
  collection: Collection;
  song: Song;
  onChange: (collection: Collection) => Promise<boolean>;
}) {
  const t = useTranslations('Songs');
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const entry = props.collection.entries[props.index];
  if (!entry) {
    return null;
  }

  async function save(next: Collection) {
    setPending(true);
    const saved = await props.onChange(next);
    setPending(false);
    if (saved) {
      setOpen(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={t('actions', { title: props.title })}
            loading={pending}
          >
            <EllipsisIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          onCloseAutoFocus={(event) => {
            if (open) {
              event.preventDefault();
            }
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              setOpen(true);
            }}
          >
            <HistoryIcon aria-hidden="true" />
            {t('change_version')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={props.collection.entries.length >= maxCollectionEntries}
            onSelect={async () => {
              await save(changeEntry(props.collection, { id: entry.id, type: 'repeat' }));
            }}
          >
            <Repeat1Icon aria-hidden="true" />
            {t('repeat_song')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={props.index === 0}
            onSelect={async () => {
              await save(changeEntry(props.collection, { id: entry.id, type: 'up' }));
            }}
          >
            <ArrowUpIcon aria-hidden="true" />
            {t('move_up')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={props.index === props.collection.entries.length - 1}
            onSelect={async () => {
              await save(changeEntry(props.collection, { id: entry.id, type: 'down' }));
            }}
          >
            <ArrowDownIcon aria-hidden="true" />
            {t('move_down')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={async () => {
              await save(changeEntry(props.collection, { id: entry.id, type: 'remove' }));
            }}
          >
            <MinusCircleIcon aria-hidden="true" />
            {t('remove')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open} onOpenChange={pending ? undefined : setOpen}>
        <DialogContent
          data-private=""
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <VersionPicker
            entry={entry}
            collection={props.collection}
            song={props.song}
            pending={pending}
            onSave={async (revision) => {
              await save(
                changeEntry(props.collection, { id: entry.id, type: 'version', revision }),
              );
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
