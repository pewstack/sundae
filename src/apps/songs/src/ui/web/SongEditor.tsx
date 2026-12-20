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
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { Textarea } from '@sundae/design-system/components/textarea';
import { CheckIcon, CopyIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { chartSections } from '../../Chart';
import type { Song, SongEdit } from '../../contracts';
import { finishedEdit, importChart, newEdit, recoverEdit } from '../../Editing';
import type { Edit } from '../../Editing';
import {
  maxCreditsLength,
  maxDetailLength,
  maxMeterLength,
  maxTempo,
  minTempo,
} from '../../Limits';
import { KeySelect } from './Chart';
import { ChartEditor, ImportChart } from './ChartEditor';
import { SaveError } from './SaveError';
import { SongCreation } from './SongCreation';

type EditorProps = {
  onBack?: () => void;
  draft: boolean;
  song?: Song;
  addArrangement?: boolean;
  editDetails?: boolean;
  churchName: string;
  library?: Song[];
  storageKey: string;
  onSave: (song: SongEdit) => Promise<boolean>;
};

function readRecovery(key: string, initial: Edit): Edit | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? recoverEdit(raw, initial) : undefined;
  } catch {
    return undefined;
  }
}

function Details(props: { edit: Edit; draft: boolean; onChange: (patch: Partial<Edit>) => void }) {
  const t = useTranslations('Songs');
  const { edit } = props;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t('title')}>
        <Input
          maxLength={maxDetailLength}
          value={edit.title}
          placeholder={props.draft ? t('untitled') : undefined}
          required={!props.draft}
          onChange={(event) => {
            props.onChange({ title: event.target.value });
          }}
        />
      </Field>
      <Field label={t('writer')}>
        <Input
          maxLength={maxDetailLength}
          value={edit.writer}
          onChange={(event) => {
            props.onChange({ writer: event.target.value });
          }}
        />
      </Field>
      <details className="min-w-0 sm:col-span-2">
        <summary className="cursor-pointer py-2 text-label text-primary">
          {t('song_details')}
          <span className="ms-2 text-caption text-subtle-foreground">
            {[edit.artist, edit.language, edit.source, edit.credits]
              .filter(Boolean)
              .join(' · ')
              .slice(0, 90)}
          </span>
        </summary>
        <div className="grid items-start gap-3 pt-2 sm:grid-cols-2">
          <Field label={t('artist')}>
            <Input
              maxLength={maxDetailLength}
              value={edit.artist}
              onChange={(event) => {
                props.onChange({ artist: event.target.value });
              }}
            />
          </Field>
          <Field label={t('language')}>
            <Input
              maxLength={maxDetailLength}
              value={edit.language}
              onChange={(event) => {
                props.onChange({ language: event.target.value });
              }}
            />
          </Field>
          <Field label={t('source')}>
            <Input
              maxLength={maxDetailLength}
              value={edit.source}
              onChange={(event) => {
                props.onChange({ source: event.target.value });
              }}
            />
          </Field>
          <Field label={t('credits')}>
            <Textarea
              rows={2}
              maxLength={maxCreditsLength}
              value={edit.credits}
              onChange={(event) => {
                props.onChange({ credits: event.target.value });
              }}
            />
          </Field>
        </div>
      </details>
      <Field label={t('arrangement')}>
        <Input
          required
          maxLength={maxDetailLength}
          value={edit.arrangement}
          onChange={(event) => {
            props.onChange({ arrangement: event.target.value });
          }}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Label className="grid content-start">
          {t('original_key')}
          <KeySelect
            label={t('original_key')}
            value={edit.key}
            allModes
            onChange={(key) => {
              props.onChange({ key });
            }}
          />
        </Label>
        <Field label={t('tempo')}>
          <Input
            type="number"
            min={minTempo}
            max={maxTempo}
            value={edit.tempo}
            required
            onChange={(event) => {
              props.onChange({ tempo: event.target.value });
            }}
          />
        </Field>
        <Field label={t('meter')}>
          <Input
            maxLength={maxMeterLength}
            value={edit.meter}
            onChange={(event) => {
              props.onChange({ meter: event.target.value });
            }}
          />
        </Field>
      </div>
    </div>
  );
}

function CopyText(props: { chart: string }) {
  const t = useTranslations('Songs');
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(props.chart);
            setCopied(true);
          } catch {
            setFailed(true);
          }
        }}
      >
        {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        {t(copied ? 'chart_copied' : 'copy_chart')}
      </Button>
      {failed && <Alert variant="warning">{t('manual_copy_hint')}</Alert>}
    </>
  );
}

function hasDuplicate(props: EditorProps, edit: Edit) {
  return (
    !props.draft &&
    !props.song &&
    edit.title.trim() &&
    props.library?.some(
      (song) =>
        song.title.localeCompare(edit.title.trim(), undefined, { sensitivity: 'base' }) === 0,
    )
  );
}

function useSongEdit(props: EditorProps) {
  const t = useTranslations('Songs');
  const locale = useLocale();
  const [state, setState] = useState(() => {
    const initial = newEdit({ ...props, defaultName: t('acoustic') });
    if (props.onBack && !props.song) {
      initial.language =
        new Intl.DisplayNames(locale, { type: 'language' }).of(locale.split('-')[0] ?? locale) ??
        '';
    }
    return { initial, edit: initial };
  });
  const { initial, edit } = state;
  const key = [
    props.storageKey,
    props.draft ? 'draft' : 'song',
    props.addArrangement ? 'add' : 'edit',
    props.song?.id ?? 'new',
  ].join('.');
  const [recovery, setRecovery] = useState(() => readRecovery(key, initial));
  const [lostRecovery, setLostRecovery] = useState(false);
  function update(patch: Partial<Edit>) {
    const next = { ...edit, ...patch };
    setState({ initial, edit: next });
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
      setLostRecovery(false);
    } catch {
      setLostRecovery(true);
    }
  }

  function discard() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      setLostRecovery(true);
    }
    setRecovery(undefined);
  }

  function restore() {
    if (recovery) {
      setState({ initial, edit: recovery });
      setRecovery(undefined);
    }
  }

  return { initial, edit, recovery, lostRecovery, update, restore, discard };
}

function RecoverSong(props: {
  recovery: Edit;
  fullPage: boolean;
  onClose: () => void;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  const t = useTranslations('Songs');
  const { recovery } = props;
  return (
    <div
      data-private=""
      data-song-editor=""
      className={props.fullPage ? 'mx-auto grid max-w-xl gap-4 py-8' : 'grid gap-3'}
    >
      <Alert>{t('recovery_hint')}</Alert>
      <p className="text-heading-4">
        {recovery.title || t('untitled')} · {recovery.arrangement}
      </p>
      <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap">{recovery.chart}</pre>
      <DialogFooter>
        <Button variant="ghost" onClick={props.onClose}>
          {t('close')}
        </Button>
        <Button variant="outline" onClick={props.onDiscard}>
          {t('discard_edits')}
        </Button>
        <Button onClick={props.onRestore}>{t('restore_edits')}</Button>
      </DialogFooter>
    </div>
  );
}

function EditorForm(props: EditorProps & { close: () => void; saving: boolean }) {
  const t = useTranslations('Songs');
  const {
    initial,
    edit,
    recovery,
    lostRecovery,
    update: change,
    restore,
    discard,
  } = useSongEdit(props);
  const [failed, setFailed] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const stale = edit.version !== initial.version;

  function update(patch: Partial<Edit>) {
    setInvalid(false);
    change(patch);
  }

  function saveLabel() {
    if (props.draft) {
      return t('save_draft');
    }
    return t(props.song && !props.addArrangement ? 'publish_revision' : 'save_song');
  }

  function applyImport(chart: string) {
    update(importChart(edit, chart));
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stale || props.saving) {
      return;
    }
    if (
      (!edit.title.trim() && !props.draft) ||
      !edit.chart.trim() ||
      !edit.arrangement.trim() ||
      (props.onBack && !chartSections(edit.chart).some((section) => section.lines.length))
    ) {
      setInvalid(true);
      return;
    }
    const saved = await props.onSave(finishedEdit(edit));
    if (saved) {
      discard();
      props.close();
    } else {
      setFailed(true);
    }
  }

  if (recovery) {
    return (
      <RecoverSong
        recovery={recovery}
        fullPage={Boolean(props.onBack)}
        onClose={props.onBack ?? props.close}
        onRestore={restore}
        onDiscard={discard}
      />
    );
  }

  const copy = (failed || stale) && <CopyText chart={edit.chart} />;
  const conflict = stale && (
    <Alert variant="warning">
      {t('review_current')}
      <p>
        {[
          initial.title,
          initial.writer,
          initial.artist,
          initial.language,
          initial.credits,
          initial.source,
          initial.arrangement,
          initial.key,
          initial.tempo,
          initial.meter,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap">{initial.chart}</pre>
      <Button
        variant="outline"
        onClick={() => {
          update({ version: initial.version });
        }}
      >
        {t('use_my_edits')}
      </Button>
    </Alert>
  );

  if (props.onBack) {
    return (
      <SongCreation
        heading={t(props.song ? 'edit' : 'new_song')}
        saveLabel={saveLabel()}
        stale={stale}
        draft={props.draft}
        editDetails={props.editDetails}
        edit={edit}
        initial={initial}
        saving={props.saving}
        onChange={update}
        onBack={props.onBack}
        onSubmit={submit}
      >
        {conflict}
        {invalid && <Alert variant="destructive">{t('missing_fields')}</Alert>}
        {hasDuplicate(props, edit) && <Alert variant="warning">{t('possible_duplicate')}</Alert>}
        {lostRecovery && <Alert variant="warning">{t('recovery_failed')}</Alert>}
        {failed && <SaveError />}
        {copy}
      </SongCreation>
    );
  }

  return (
    <form
      className="grid min-w-0 gap-4"
      data-unsaved={edit !== initial || undefined}
      onSubmit={submit}
    >
      {conflict}
      <fieldset className="grid min-w-0 gap-4" disabled={props.saving}>
        <ImportChart hasText={Boolean(edit.chart)} onImport={applyImport} />
        <Details edit={edit} draft={props.draft} onChange={update} />
        {hasDuplicate(props, edit) && <Alert variant="warning">{t('possible_duplicate')}</Alert>}
        <ChartEditor
          value={edit.chart}
          onChange={(chart) => {
            update({ chart });
          }}
          onImport={applyImport}
        />
      </fieldset>
      <div className="sticky -bottom-4 grid max-h-[45dvh] gap-2 overflow-y-auto border-t border-border bg-popover pt-3 pb-1 sm:-bottom-6">
        {invalid && <Alert variant="destructive">{t('missing_fields')}</Alert>}
        {failed && <SaveError />}
        {lostRecovery && <Alert variant="warning">{t('recovery_failed')}</Alert>}
        <DialogFooter className="items-center">
          {!lostRecovery && edit !== initial && (
            <span className="me-auto text-caption text-subtle-foreground">
              {t('recovery_status')}
            </span>
          )}
          {copy}
          <DialogClose asChild>
            <Button variant="outline" disabled={props.saving} onClick={discard}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" loading={props.saving} disabled={stale}>
            {saveLabel()}
          </Button>
        </DialogFooter>
      </div>
    </form>
  );
}

export function EditSongButton(props: {
  details?: boolean;
  onEdit: (editor: 'song' | 'details') => void;
}) {
  const t = useTranslations('Songs');
  const label = t(props.details ? 'edit_details' : 'edit');
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={() => {
        props.onEdit(props.details ? 'details' : 'song');
      }}
    >
      <PencilIcon aria-hidden="true" />
    </Button>
  );
}

export function SongEditor(props: EditorProps) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = (
    <EditorForm
      {...props}
      saving={saving}
      onSave={async (song) => {
        setSaving(true);
        const saved = await props.onSave(song);
        setSaving(false);
        return saved;
      }}
      close={() => {
        setOpen(false);
      }}
    />
  );
  if (props.onBack) {
    return form;
  }
  const createLabel = props.draft ? 'new_draft' : 'new_song';
  const label = t(props.addArrangement ? 'add_arrangement' : createLabel);
  return (
    <Dialog open={open} onOpenChange={saving ? undefined : setOpen}>
      <DialogTrigger asChild>
        {props.addArrangement ? (
          <Button size="icon" variant="ghost" aria-label={label} title={label}>
            <PlusIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button size={props.draft ? 'default' : 'icon'} aria-label={label} title={label}>
            <PlusIcon aria-hidden="true" />
            {props.draft && label}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent data-private="" className="p-4 sm:max-w-4xl sm:p-6">
        <DialogHeader>
          <DialogTitle>
            {label} · {props.churchName}
          </DialogTitle>
          <DialogDescription>{t(props.draft ? 'private_hint' : 'library_hint')}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
