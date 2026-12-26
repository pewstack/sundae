import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { FolderOpenIcon, PaperclipIcon, UploadIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  Attachment,
  MediaActions,
  MediaChange,
  MediaChoice,
  MediaLibrary,
  MediaResult,
  MediaTarget,
} from '../../contracts';
import { mediaLimit } from '../../contracts/Media';
import { MediaFileView } from './MediaFileView';
import { Pages } from './Pagination';

export type Library = MediaActions & {
  upload: (file: File, assetId?: string) => Promise<MediaResult>;
};

type Version = MediaLibrary['results'][number];
type Destination = {
  target: MediaTarget;
  choices: MediaChoice[];
  replace?: Attachment;
};

function useLibrary(actions: Library) {
  const [search, setSearch] = useState({ query: '', page: 0 });
  const [data, setData] = useState<MediaLibrary>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Exclude<MediaResult, 'ok'>>();
  async function load(next: typeof search) {
    setBusy(true);
    setError(undefined);
    setData(undefined);
    setSearch(next);
    const result = await actions.search(next).catch(() => null);
    setData(result ?? undefined);
    if (!result) {
      setError('unavailable');
    }
    setBusy(false);
  }
  async function submit(request: Promise<MediaResult>) {
    setBusy(true);
    setError(undefined);
    const result = await request.catch(() => 'failed' as const);
    setBusy(false);
    if (result !== 'ok') {
      setError(result);
      if (result === 'unavailable') {
        setData(undefined);
      }
      return false;
    }
    return true;
  }
  return { data, busy, error, submit, load, search };
}

type Controller = ReturnType<typeof useLibrary>;

function Upload(props: {
  actions: Library;
  state: Controller;
  version?: Version;
  onDone: () => void;
}) {
  const t = useTranslations('Planner');
  const [selected, setSelected] = useState<File>();
  const { state, version } = props;
  const label = version ? t('media_new_version') : t('media_upload');
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!selected) {
          return;
        }
        const form = event.currentTarget;
        const valid = selected.size && selected.size <= mediaLimit;
        const saved = await state.submit(
          valid ? props.actions.upload(selected, version?.assetId) : Promise.resolve('media_size'),
        );
        if (saved) {
          form.reset();
          setSelected(undefined);
          props.onDone();
          await state.load({ query: '', page: 0 });
        }
      }}
    >
      <Field label={t('media_choose')} className="min-w-0 flex-auto">
        <Input
          type="file"
          required
          onChange={(event) => {
            setSelected(event.target.files?.[0]);
          }}
        />
      </Field>
      <Button type="submit" disabled={!selected} loading={state.busy && Boolean(selected)}>
        <UploadIcon aria-hidden="true" />
        {label}
      </Button>
    </form>
  );
}

function ManageVersion(props: { actions: Library; state: Controller; version: Version }) {
  const t = useTranslations('Planner');
  const { actions, state, version } = props;
  const [mode, setMode] = useState<'rename' | 'delete' | 'upload'>();
  const [title, setTitle] = useState(version.title);
  async function edit(change: MediaChange) {
    if (await state.submit(actions.change(change))) {
      setMode(undefined);
      await state.load({ query: state.search.query, page: 0 });
    }
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      {!mode && !version.deleting && (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setMode('upload');
            }}
          >
            {t('media_new_version')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setMode('rename');
            }}
          >
            {t('media_rename')}
          </Button>
        </>
      )}
      {!mode && (
        <Button
          variant="destructive-ghost"
          size="sm"
          onClick={() => {
            setMode('delete');
          }}
        >
          {t('media_delete')}
        </Button>
      )}
      {mode === 'upload' && (
        <Upload
          {...props}
          onDone={() => {
            setMode(undefined);
          }}
        />
      )}
      {mode === 'rename' && (
        <>
          <Field label={t('media_title')}>
            <Input
              value={title}
              maxLength={180}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </Field>
          <Button
            disabled={!title.trim()}
            onClick={() => {
              void edit({ type: 'rename', assetId: version.assetId, title });
            }}
          >
            {t('media_rename')}
          </Button>
        </>
      )}
      {mode === 'delete' && (
        <Button
          variant="destructive"
          onClick={() => {
            void edit({ type: 'delete', fileId: version.id });
          }}
        >
          {t('media_confirm')}
        </Button>
      )}
      {mode && (
        <Button
          variant="ghost"
          onClick={() => {
            setMode(undefined);
          }}
        >
          {t('close')}
        </Button>
      )}
    </div>
  );
}

function choiceKey(choice: Pick<MediaChoice, 'id' | 'teamId'>) {
  return `${choice.teamId ?? ''}.${choice.id}`;
}

function Browser(props: {
  actions: Library;
  state: Controller;
  destination?: Destination;
  onClose: () => void;
}) {
  const t = useTranslations('Planner');
  const { actions, state, destination } = props;
  const { search, data, error } = state;
  const replace = destination?.replace;
  const [query, setQuery] = useState('');
  const [audience, setAudience] = useState(
    replace?.positionId ? choiceKey({ id: replace.positionId, teamId: replace.teamId }) : '',
  );
  const selected = destination?.choices.find((choice) => choiceKey(choice) === audience);
  async function attach(fileId: string) {
    if (
      destination &&
      (await state.submit(
        actions.change({
          type: 'attach',
          fileId,
          target: destination.target,
          replace: replace?.id,
          positionId: selected?.id,
          teamId: selected?.teamId,
        }),
      ))
    ) {
      props.onClose();
    }
  }
  return (
    <fieldset disabled={state.busy} className="grid min-w-0 gap-3">
      <Upload
        actions={actions}
        state={state}
        onDone={() => {
          setQuery('');
        }}
      />
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void state.load({ query, page: 0 });
        }}
      >
        <Input
          type="search"
          aria-label={t('media_search')}
          placeholder={t('media_search')}
          maxLength={180}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <Button variant="outline" type="submit">
          {t('media_search')}
        </Button>
      </form>
      {destination && (
        <Field label={t('media_visibility')}>
          <NativeSelect
            value={audience}
            onChange={(event) => {
              setAudience(event.target.value);
            }}
          >
            <NativeSelectOption value="">{t('media_everyone')}</NativeSelectOption>
            {audience && !selected && (
              <NativeSelectOption value={audience} disabled>
                {t('unavailable')}
              </NativeSelectOption>
            )}
            {destination.choices.map((choice) => (
              <NativeSelectOption key={choiceKey(choice)} value={choiceKey(choice)}>
                {choice.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {error && (
        <Alert variant="warning" className="sticky top-0 z-10">
          {t(error === 'invalid' ? 'media_invalid' : error)}
        </Alert>
      )}
      {state.busy && <output>{t('media_busy')}</output>}
      {data && !data.results.length && <p>{t('media_empty')}</p>}
      <ul className="grid divide-y divide-border">
        {data?.results.map((version) => (
          <li key={version.id} className="grid min-w-0 gap-2 py-3">
            <strong className="wrap-anywhere">{version.title}</strong>
            {version.deleting ? (
              <Alert variant="warning">{t('media_deleting')}</Alert>
            ) : (
              <>
                <MediaFileView file={version} />
                {destination && (
                  <Button
                    className="justify-self-start"
                    disabled={Boolean(audience && !selected)}
                    onClick={() => {
                      void attach(version.id);
                    }}
                  >
                    <PaperclipIcon aria-hidden="true" />
                    {t(replace ? 'media_replace' : 'media_attach')}
                  </Button>
                )}
              </>
            )}
            <ManageVersion actions={actions} state={state} version={version} />
          </li>
        ))}
      </ul>
      <Pages
        page={search.page}
        hasNext={Boolean(data?.more)}
        onPage={(page) => {
          void state.load({ ...search, page });
        }}
      />
    </fieldset>
  );
}

export function LibraryDialog(props: {
  actions: Library;
  destination?: Destination;
  label?: string;
  inMenu?: boolean;
  fromMenu?: { trigger: React.RefObject<HTMLButtonElement | null>; onClose: () => void };
}) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(Boolean(props.fromMenu));
  const heading = useRef<HTMLHeadingElement>(null);
  const state = useLibrary(props.actions);
  const title = props.label ?? t('media_library');
  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      props.fromMenu?.onClose();
    }
  }
  return (
    <Dialog open={open} onOpenChange={state.busy ? undefined : changeOpen}>
      {!props.fromMenu && (
        <DialogTrigger asChild>
          <Button
            size={props.destination ? 'sm' : 'default'}
            variant={props.inMenu ? 'ghost' : 'outline'}
            className={props.inMenu ? 'justify-start' : undefined}
          >
            <FolderOpenIcon aria-hidden="true" />
            {title}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        data-private=""
        className="sm:max-w-2xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus();
          void state.load({ query: '', page: 0 });
        }}
        onCloseAutoFocus={(event) => {
          if (props.fromMenu) {
            event.preventDefault();
            props.fromMenu.trigger.current?.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle ref={heading} tabIndex={-1}>
            {title}
          </DialogTitle>
          <DialogDescription>{t('media_hint')}</DialogDescription>
        </DialogHeader>
        <Browser
          {...props}
          state={state}
          onClose={() => {
            changeOpen(false);
          }}
        />
        <DialogClose asChild>
          <Button disabled={state.busy} variant="outline">
            {t('close')}
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
