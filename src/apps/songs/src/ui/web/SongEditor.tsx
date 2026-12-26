import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { CheckIcon, CopyIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import type { Song, SongEdit } from '../../contracts';
import { finishedEdit, newEdit, recoverEdit } from '../../Editing';
import type { Edit } from '../../Editing';
import { songEditSchema } from '../../validations';
import { SaveError } from './SaveError';
import { SongCreation } from './SongCreation';
import { useEditingHold } from './SongsActivity';
import { useSongLookup } from './useSongLookup';

type EditorProps = {
  onBack?: () => void;
  song?: Song;
  addArrangement?: boolean;
  editDetails?: boolean;
  churchName: string;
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

function DuplicateWarning(props: { title: string }) {
  const t = useTranslations('Songs');
  const result = useSongLookup({ type: 'titles' });
  const title = props.title.trim();
  return title &&
    result?.type === 'titles' &&
    result.titles.some(
      (item) => item.localeCompare(title, undefined, { sensitivity: 'base' }) === 0,
    ) ? (
    <Alert variant="warning">{t('possible_duplicate')}</Alert>
  ) : null;
}

function useSongEdit(props: EditorProps) {
  const t = useTranslations('Songs');
  const locale = useLocale();
  const [state, setState] = useState(() => {
    const initial = newEdit({ ...props, defaultName: t('acoustic') });
    if (!props.song) {
      initial.language =
        new Intl.DisplayNames(locale, { type: 'language' }).of(locale.split('-')[0] ?? locale) ??
        '';
    }
    return { initial, edit: initial };
  });
  const { initial, edit } = state;
  const key = [
    props.storageKey,
    'song',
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
  useEditingHold();
  return (
    <div
      data-private=""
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
  const isRevision = props.song && !props.addArrangement;
  const createLabel = t(props.addArrangement ? 'add_arrangement' : 'new_song');

  function update(patch: Partial<Edit>) {
    setInvalid(false);
    change(patch);
  }

  function cancel() {
    discard();
    props.close();
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stale || props.saving) {
      return;
    }
    const song = songEditSchema.safeParse(finishedEdit(edit));
    if (!song.success) {
      setInvalid(true);
      return;
    }
    const saved = await props.onSave(song.data);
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
          initial.ccli,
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

  return (
    <SongCreation
      heading={isRevision ? t('edit') : createLabel}
      saveLabel={t(isRevision ? 'publish_revision' : 'save_song')}
      stale={stale}
      editDetails={props.editDetails}
      edit={edit}
      initial={initial}
      saving={props.saving}
      dialog={!props.onBack}
      onChange={update}
      onExit={props.onBack ?? cancel}
      onSubmit={submit}
    >
      {conflict}
      {invalid && <Alert variant="destructive">{t('missing_fields')}</Alert>}
      {!props.song && <DuplicateWarning title={edit.title} />}
      {lostRecovery && <Alert variant="warning">{t('recovery_failed')}</Alert>}
      {!lostRecovery && edit !== initial && (
        <p className="text-caption text-subtle-foreground">{t('recovery_status')}</p>
      )}
      {failed && <SaveError />}
      {(failed || stale) && <CopyText chart={edit.chart} />}
    </SongCreation>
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
      id={props.details ? 'songs-edit-details' : 'songs-edit'}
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
  const label = t(props.addArrangement ? 'add_arrangement' : 'new_song');
  return (
    <Dialog open={open} onOpenChange={saving ? undefined : setOpen}>
      <DialogTrigger asChild>
        <Button
          size="icon"
          variant={props.addArrangement ? 'ghost' : 'default'}
          aria-label={label}
          title={label}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent data-private="" className="flex flex-col sm:max-w-6xl sm:p-6">
        <DialogHeader>
          <DialogTitle>
            {label} · {props.churchName}
          </DialogTitle>
          <DialogDescription>{t('library_hint')}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
