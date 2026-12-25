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
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  NoteInput,
  NoteOptions,
  PlanNote,
  PlannerActions,
  PlannerResult,
  PlannerSnapshot,
} from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { mayEditNote } from '../../permissions';

type EditorProps = {
  options: NoteOptions;
  rights: PlannerRights;
  target: { id: string; version: number };
  itemId?: string;
  previous?: PlanNote;
  onSave: PlannerActions['change'];
};

function textField(fields: FormData, key: string) {
  const value = fields.get(key);
  return typeof value === 'string' ? value : '';
}

function noteFields(props: EditorProps) {
  const { previous, rights, itemId, options } = props;
  const shared = itemId ? rights.canEditOrder : rights.canEditDetails;
  const categories = options.categories.filter(
    (entry) => entry.scope === 'both' || entry.scope === (itemId ? 'item' : 'plan'),
  );
  const initial = previous?.teamId ?? previous?.audience ?? (shared ? 'everyone' : 'private');
  const available =
    !previous ||
    (categories.some((entry) => entry.id === previous.categoryId) &&
      (!previous.teamId || options.teams.some((team) => team.id === previous.teamId)));
  return { initial, available, categories, shared };
}

function NoteEditor(props: EditorProps) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const { previous, rights, itemId, options } = props;
  const { initial, available, categories, shared } = noteFields(props);
  if (
    previous
      ? !mayEditNote(rights, previous)
      : !categories.length || (!shared && !rights.canUsePrivateNotes)
  ) {
    return null;
  }

  async function save(note: NoteInput, remove = false) {
    setBusy(true);
    const result = await props.onSave({
      type: 'note',
      ...props.target,
      note,
      settingsVersion: options.version,
      remove,
    });
    setBusy(false);
    if (result === 'ok') {
      setOpen(false);
    } else {
      setError(result);
    }
  }

  const title = t(previous ? 'edit_note' : 'add_note');
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value);
          setError(undefined);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" className="px-0 text-caption print:hidden" variant="link">
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t(available ? 'note_hint' : 'note_retired')}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const recipient = textField(fields, 'recipient');
            const team = recipient !== 'everyone' && recipient !== 'private';
            await save({
              id: previous?.id ?? crypto.randomUUID(),
              itemId,
              categoryId: textField(fields, 'categoryId'),
              audience: recipient === 'everyone' || recipient === 'private' ? recipient : 'team',
              teamId: team ? recipient : undefined,
              text: textField(fields, 'text'),
            });
          }}
        >
          {available && (
            <>
              <Field label={t('category')}>
                <NativeSelect name="categoryId" defaultValue={previous?.categoryId}>
                  {categories.map((entry) => (
                    <NativeSelectOption key={entry.id} value={entry.id}>
                      {entry.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t('note_recipient')}>
                <NativeSelect name="recipient" defaultValue={initial}>
                  {shared && (
                    <NativeSelectOption value="everyone">{t('media_everyone')}</NativeSelectOption>
                  )}
                  {rights.canUsePrivateNotes && (
                    <NativeSelectOption value="private">{t('private_note')}</NativeSelectOption>
                  )}
                  {shared &&
                    options.teams.map((team) => (
                      <NativeSelectOption key={team.id} value={team.id}>
                        {t('team_note', { name: team.name })}
                      </NativeSelectOption>
                    ))}
                </NativeSelect>
              </Field>
              <Field label={t('note_text')}>
                <Textarea
                  name="text"
                  defaultValue={previous?.text}
                  required
                  maxLength={2000}
                  rows={4}
                />
              </Field>
            </>
          )}
          {error && <p role="alert">{t(error)}</p>}
          <DialogFooter>
            {previous && (
              <Button
                variant="outline"
                type="button"
                disabled={busy}
                onClick={async () => {
                  const { category: _category, team: _team, ...note } = previous;
                  await save(note, true);
                }}
              >
                {t('remove_note')}
              </Button>
            )}
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={busy}>
                {t('close')}
              </Button>
            </DialogClose>
            {available && (
              <Button type="submit" loading={busy}>
                {t('save_note')}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PrintRecipient(props: {
  notes?: PlanNote[];
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('Planner');
  const teams = new Map(
    props.notes?.flatMap((note) =>
      note.teamId && note.team ? [[note.teamId, note.team] as const] : [],
    ),
  );
  if (!teams.size) {
    return null;
  }
  return (
    <Field label={t('print_recipient')}>
      <NativeSelect
        value={props.value}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      >
        <NativeSelectOption value="everyone">{t('media_everyone')}</NativeSelectOption>
        {[...teams].map(([id, name]) => (
          <NativeSelectOption key={id} value={id}>
            {t('team_note', { name })}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value="mine">{t('print_mine')}</NativeSelectOption>
      </NativeSelect>
    </Field>
  );
}

export function PlanNotes(props: {
  snapshot: PlannerSnapshot;
  rights: PlannerRights;
  itemId?: string;
  printFor: string;
  preview: boolean;
  onSave?: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const { extraNotes, noteOptions, active } = props.snapshot;
  const editor = props.onSave &&
    noteOptions &&
    active &&
    !active.archived && {
      options: noteOptions,
      rights: props.rights,
      target: { id: active.id, version: active.version },
      itemId: props.itemId,
      onSave: props.onSave,
    };
  const notes = extraNotes?.filter(
    (note) => note.itemId === props.itemId && !(props.preview && note.audience === 'private'),
  );
  return (
    <>
      {notes?.map((note) => {
        const print =
          note.audience === 'everyone' ||
          (note.audience === 'team' &&
            (props.printFor === 'mine' || props.printFor === note.teamId));
        const label =
          note.audience === 'team'
            ? t('team_note', { name: note.team ?? '' })
            : t(note.audience === 'private' ? 'private_note' : 'media_everyone');
        return (
          <div key={note.id} className={print ? 'print:break-inside-avoid' : 'print:hidden'}>
            <div className="flex flex-wrap items-center gap-x-3 text-caption-bold text-subtle-foreground">
              {note.category} · {label}
              {editor && <NoteEditor {...editor} previous={note} />}
            </div>
            <p className="text-body-sm whitespace-pre-wrap">{note.text}</p>
          </div>
        );
      })}
      {editor && <NoteEditor {...editor} />}
    </>
  );
}
