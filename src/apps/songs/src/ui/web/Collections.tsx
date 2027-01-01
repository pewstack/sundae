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
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { RadioGroup, RadioGroupItem } from '@sundae/design-system/components/radio-group';
import { SearchField } from '@sundae/design-system/components/search-field';
import { CopyPlusIcon, ListPlusIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Collection, SongSummary } from '../../contracts';
import { addToCollection } from '../../Library';
import { maxCollectionEntries, maxDetailLength } from '../../Limits';
import { collectionVisibility, createCollection } from '../../Rehearsal';
import { SaveError } from './SaveError';
import { useSongLookup } from './useSongLookup';

export { EntryActions } from './EntryActions';

type SaveCollection = (collection: Collection) => Promise<boolean>;

type CollectionAction =
  | { action: 'new'; churchName: string }
  | { action: 'edit' | 'duplicate'; collection: Collection };

type Visibility = ReturnType<typeof collectionVisibility>;

function CollectionVisibility(props: {
  visibility: Visibility;
  disabled: boolean;
  onChange: (visibility: Visibility) => void;
}) {
  const t = useTranslations('Songs');
  return (
    <RadioGroup
      aria-label={t('collection_visibility')}
      value={props.visibility}
      onValueChange={(value) => {
        if (value === 'private' || value === 'public' || value === 'locked') {
          props.onChange(value);
        }
      }}
      disabled={props.disabled}
      className="gap-2"
    >
      {(['private', 'locked', 'public'] as const).map((visibility) => (
        <Label
          key={visibility}
          className="cursor-pointer gap-3 rounded-md border border-border p-3 has-[[data-state=checked]]:border-primary"
        >
          <RadioGroupItem value={visibility} aria-label={t(`collection_${visibility}`)} />
          <span>
            {t(`collection_${visibility}`)}
            <span className="mt-1 block font-normal text-subtle-foreground">
              {t(`collection_${visibility}_hint`)}
            </span>
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}

function CollectionEditor(props: CollectionAction & { canShare: boolean; onSave: SaveCollection }) {
  const t = useTranslations('Songs');
  const [editBase, setEditBase] = useState<Collection>();
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const edit = props.action === 'edit';
  const label = edit ? t('edit_collection') : t('duplicate_collection');
  const saveLabel = edit ? t('save_collection') : label;
  const hint =
    props.action === 'duplicate'
      ? t('duplicate_collection_hint', { title: props.collection.title })
      : t('edit_collection_hint');
  const Icon = edit ? PencilIcon : CopyPlusIcon;

  function show(next: boolean) {
    if (pending) {
      return;
    }
    // Keep the draft and its expected version together across manual refreshes.
    const original = next && edit ? props.collection : undefined;
    setEditBase(original);
    setVisibility(collectionVisibility(original));
    if (next && props.action !== 'new') {
      const current = props.collection.title;
      setTitle(
        edit
          ? current
          : t('collection_copy_name', { title: current }).slice(0, maxDetailLength).toWellFormed(),
      );
    } else {
      setTitle('');
    }
    setOpen(next);
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = title.trim();
    if (!open || pending || !name) {
      return;
    }
    setPending(true);
    const sharing = {
      isPublic: props.canShare && visibility !== 'private',
      isLocked: props.canShare && visibility === 'locked',
    };
    const collection = editBase
      ? { ...editBase, title: name, ...sharing }
      : createCollection({
          title: name,
          ...sharing,
          original: props.action === 'duplicate' ? props.collection : undefined,
        });
    const saved = await props.onSave(collection);
    setPending(false);
    if (saved) {
      setEditBase(undefined);
      setOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        {props.action === 'new' ? (
          <Button>
            <PlusIcon aria-hidden="true" />
            {t('new_collection')}
          </Button>
        ) : (
          <Button size="icon" variant="ghost" className="size-11" aria-label={label} title={label}>
            <Icon aria-hidden="true" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{props.action === 'new' ? t('new_collection') : label}</DialogTitle>
          <DialogDescription>
            {props.action === 'new' ? (
              <>
                {props.churchName} · {t('collection_hint')}
              </>
            ) : (
              hint
            )}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" data-unsaved="true" onSubmit={submit}>
          <Field label={t('collection_name')}>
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
          {!props.canShare && <p className="text-body-sm">{t('collection_private_hint')}</p>}
          {props.canShare && (!edit || props.collection.isOwner) && (
            <CollectionVisibility
              visibility={visibility}
              disabled={pending}
              onChange={setVisibility}
            />
          )}
          <SaveError />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={pending}>
                {t('cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!title.trim()} loading={pending}>
              {props.action === 'new' ? t('create_collection') : saveLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NewCollection(props: {
  churchName: string;
  canShare: boolean;
  onSave: SaveCollection;
}) {
  return <CollectionEditor action="new" {...props} />;
}

export function CollectionPicker(props: {
  collections: Collection[];
  current: Collection;
  onChange: (id: string) => void;
  canShare: boolean;
  canEdit: boolean;
  onSave: SaveCollection;
}) {
  const t = useTranslations('Songs');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center">
      <NativeSelect
        id="songs-collection"
        aria-label={t('collection')}
        value={props.current.id}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      >
        {props.collections.map((collection) => (
          <NativeSelectOption key={collection.id} value={collection.id}>
            {collection.title} · {t(`collection_${collectionVisibility(collection)}`)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {props.canEdit && (
        <CollectionEditor
          action="edit"
          collection={props.current}
          canShare={props.canShare}
          onSave={props.onSave}
        />
      )}
      <CollectionEditor
        action="duplicate"
        collection={props.current}
        canShare={props.canShare}
        onSave={props.onSave}
      />
    </div>
  );
}

function SongPicker(props: {
  collection: Collection;
  pending?: string;
  onAdd: (song: SongSummary) => void;
}) {
  const t = useTranslations('Songs');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const response = useSongLookup({ type: 'picker', search: query.trim(), page });
  const results = response?.type === 'picker' ? response.results : undefined;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('add_song')}</DialogTitle>
        <DialogDescription>
          {t('add_song_hint', { title: props.collection.title })}
        </DialogDescription>
      </DialogHeader>
      {results?.empty ? (
        <p>{t('collection_library_empty')}</p>
      ) : (
        <>
          <SearchField
            label={t('search')}
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(0);
            }}
          />
          <div className="grid max-h-[45dvh] min-w-0 content-start gap-1 overflow-y-auto p-1">
            {results?.items.length ? (
              results.items.map(({ song, snippet }) => (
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
                      {t('arrangement_revision', {
                        name: song.arrangement,
                        revision: song.revision,
                      })}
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
              <output>{t(results ? 'no_results' : 'loading')}</output>
            )}
          </div>
          {(page > 0 || results?.hasNext) && (
            <div className="flex justify-between gap-2">
              <Button
                variant="outline"
                disabled={!page || Boolean(props.pending)}
                onClick={() => {
                  setPage(page - 1);
                }}
              >
                {t('previous_page')}
              </Button>
              <Button
                variant="outline"
                disabled={!results?.hasNext || Boolean(props.pending)}
                onClick={() => {
                  setPage(page + 1);
                }}
              >
                {t('next_page')}
              </Button>
            </div>
          )}
        </>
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

export function AddSong(props: { collection: Collection; onSave: SaveCollection }) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string>();
  if (props.collection.entries.length >= maxCollectionEntries) {
    return <p className="text-body-sm">{t('collection_full', { count: maxCollectionEntries })}</p>;
  }
  async function add(song: SongSummary) {
    setPending(song.id);
    const saved = await props.onSave(addToCollection(props.collection, song));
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
        <SongPicker collection={props.collection} pending={pending} onAdd={add} />
      </DialogContent>
    </Dialog>
  );
}
