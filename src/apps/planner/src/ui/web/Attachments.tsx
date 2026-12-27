import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { PaperclipIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Attachment, MediaChoice, MediaResult, MediaTarget } from '../../contracts';
import { MediaFileView } from './MediaFileView';
import type { Library } from './MediaLibrary';
import { LibraryDialog } from './MediaLibrary';

export type AttachmentProps = {
  files?: Attachment[];
  actions?: Library;
  target: MediaTarget;
  choices?: MediaChoice[];
  showAudience: boolean;
};

function AttachedFile(props: AttachmentProps & { file: Attachment }) {
  const { file, target, actions, choices = [] } = props;
  const t = useTranslations('Planner');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MediaResult>();
  const editable = actions && (!file.recurring || target.type === 'service');
  async function detach() {
    if (actions) {
      setBusy(true);
      const result = await actions
        .change({ type: 'detach', fileId: file.id, target })
        .catch(() => 'failed' as const);
      setError(result);
      setBusy(false);
    }
  }
  return (
    <li className="grid gap-1 border-s-2 border-border ps-3">
      <span className="text-caption text-subtle-foreground">
        {file.recurring && t('media_recurring')}
        {props.showAudience && file.recurring && ' · '}
        {props.showAudience && (file.audience ?? t('media_everyone'))}
      </span>
      <MediaFileView file={file} />
      {editable && (
        <div className="flex flex-wrap gap-1">
          <LibraryDialog
            key={target.version}
            actions={actions}
            destination={{ target, choices, replace: file }}
            label={t('media_replace')}
          />
          <Button
            size="sm"
            loading={busy}
            variant="ghost"
            onClick={() => {
              void detach();
            }}
          >
            {t('media_detach')}
          </Button>
        </div>
      )}
      {error && error !== 'ok' && (
        <Alert variant="warning">{t(error === 'conflict' ? 'conflict' : 'failed')}</Alert>
      )}
    </li>
  );
}

export function Attachments(props: AttachmentProps) {
  const t = useTranslations('Planner');
  const { actions, target, choices = [], files } = props;
  if (!actions && !files?.length) {
    return null;
  }
  return (
    <div data-private="" className="grid min-w-0 justify-items-start gap-2 print:hidden">
      {files && files.length > 0 && (
        <ul className="grid w-full min-w-0 gap-2">
          {files.map((file) => (
            <AttachedFile {...props} key={`${Boolean(file.recurring)}.${file.id}`} file={file} />
          ))}
        </ul>
      )}
      {actions && !target.itemId && (
        <LibraryDialog
          key={target.version}
          actions={actions}
          destination={{ target, choices }}
          label={t(target.type === 'service' ? 'media_service' : 'media_plan')}
        />
      )}
    </div>
  );
}

export function ItemAttachments(props: AttachmentProps & { name: string }) {
  const t = useTranslations('Planner');
  const trigger = useRef<HTMLButtonElement>(null);
  const count = props.files?.length;
  if (!count) {
    return null;
  }
  const label = `${t('media_attachments')} · ${props.name} · ${count}`;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          ref={trigger}
          variant="ghost"
          className="shrink-0 gap-1 px-1 text-primary print:hidden"
          aria-label={label}
          title={label}
        >
          <PaperclipIcon aria-hidden="true" />
          {count}
        </Button>
      </DialogTrigger>
      <DialogContent
        data-private=""
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          // Detaching the last file removes the trigger along with the dialog.
          if (!trigger.current && props.target.itemId) {
            event.preventDefault();
            document
              .querySelector<HTMLElement>(`#edit-${CSS.escape(props.target.itemId)}`)
              ?.focus();
          }
        }}
      >
        <DialogTitle>{label}</DialogTitle>
        <Attachments {...props} />
        <DialogClose asChild>
          <Button variant="outline">{t('close')}</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
