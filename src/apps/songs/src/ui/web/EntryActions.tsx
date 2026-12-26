import { Alert } from '@sundae/design-system/components/alert';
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
  ListOrderedIcon,
  MinusCircleIcon,
  Repeat1Icon,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import { transposeChart } from '../../Chart';
import type { Collection, CollectionEntry, Song } from '../../contracts';
import { maxCollectionEntries } from '../../Limits';
import { changeEntry, revisionKey } from '../../Rehearsal';
import { Chart } from './Chart';
import { SaveError } from './SaveError';
import { SequenceEditor } from './SequenceEditor';
import { useRevision, useSongLookup } from './useSongLookup';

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
  const versions = useSongLookup({ type: 'versions', songId: props.song.songId });
  const options = versions?.type === 'versions' ? versions.versions : [];
  const { song: selected } = useRevision(props.song, revisionId);
  const key = revisionKey(props.entry.key, selected?.key ?? props.entry.key);
  const sequence = selected?.chart === props.song.chart ? props.entry.sequence : undefined;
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
      {options.length > 1 ? (
        <Field label={t('arrangement_version')}>
          <NativeSelect
            value={revisionId}
            disabled={props.pending}
            onChange={(event) => {
              setRevisionId(event.target.value);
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
      )}
      {selected && (
        <div className="grid min-w-0 gap-3">
          {props.entry.sequence && !sequence && (
            <Alert variant="warning">{t('sequence_version_reset')}</Alert>
          )}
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
            <Chart
              chart={transposeChart(selected.chart, { from: selected.key, to: key })}
              sequence={sequence}
              chords
            />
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
  const [dialog, setDialog] = useState<{
    type: 'version' | 'sequence';
    collection: Collection;
    entry: CollectionEntry;
    song: Song;
  }>();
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
      setDialog(undefined);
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
            if (dialog) {
              event.preventDefault();
            }
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              setDialog({ type: 'version', collection: props.collection, entry, song: props.song });
            }}
          >
            <HistoryIcon aria-hidden="true" />
            {t('change_version')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setDialog({
                type: 'sequence',
                collection: props.collection,
                entry,
                song: props.song,
              });
            }}
          >
            <ListOrderedIcon aria-hidden="true" />
            {t('edit_sequence')}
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
      <Dialog
        open={Boolean(dialog)}
        onOpenChange={(open) => {
          if (!open && !pending) {
            setDialog(undefined);
          }
        }}
      >
        <DialogContent
          data-private=""
          className={dialog?.type === 'sequence' ? 'sm:max-w-4xl' : undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          {dialog?.type === 'version' && (
            <VersionPicker
              {...dialog}
              pending={pending}
              onSave={async (revision) => {
                await save(
                  changeEntry(dialog.collection, {
                    id: dialog.entry.id,
                    type: 'version',
                    originalChart: dialog.song.chart,
                    revision,
                  }),
                );
              }}
            />
          )}
          {dialog?.type === 'sequence' && (
            <SequenceEditor
              entry={dialog.entry}
              song={dialog.song}
              pending={pending}
              onSave={async (sequence) => {
                await save(
                  changeEntry(dialog.collection, {
                    id: dialog.entry.id,
                    type: 'sequence',
                    sequence,
                  }),
                );
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
