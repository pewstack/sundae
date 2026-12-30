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
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { ExternalLinkIcon, FileAudioIcon, FileTextIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { attachmentAccept, matchingAttachments, referenceUrl } from '../../Attachments';
import { keys } from '../../Chart';
import type { Key } from '../../Chart';
import type { ChartTarget, Song, SongAttachment, SongFiles } from '../../contracts';
import { maxAttachmentBytes, maxAttachments, maxDetailLength } from '../../Limits';
import { attachmentChangeSchema } from '../../validations';
import { PdfMarkup } from './PdfMarkup';

type FilesProps = {
  song: Song;
  performanceKey: Key;
  pin?: ChartTarget['pin'];
} & (
  | { files: SongFiles; canEdit: boolean; download?: never }
  | { download: Map<string, Blob>; canEdit: false; files?: never }
);

function AttachmentFields(props: { performanceKey: Key }) {
  const t = useTranslations('Songs');
  const [link, setLink] = useState(false);
  return (
    <>
      <Field label={t('attachment_name')}>
        <Input required name="name" maxLength={maxDetailLength} />
      </Field>
      <Field label={t('attachment_type')}>
        <NativeSelect
          name="type"
          onChange={(event) => {
            setLink(event.target.value === 'link');
          }}
        >
          <NativeSelectOption value="file">{t('attachment_upload')}</NativeSelectOption>
          <NativeSelectOption value="link">{t('attachment_link')}</NativeSelectOption>
        </NativeSelect>
      </Field>
      {link ? (
        <Field label={t('attachment_url')} key="link">
          <Input required name="url" type="url" maxLength={2048} />
        </Field>
      ) : (
        <Field
          label={t('attachment_file')}
          description={t('attachment_formats', { size: maxAttachmentBytes / 1024 / 1024 })}
          key="file"
        >
          <Input type="file" name="file" required accept={attachmentAccept} />
        </Field>
      )}
      <Field label={t('attachment_key')}>
        <NativeSelect name="key" defaultValue={props.performanceKey}>
          <NativeSelectOption value="">{t('all_keys')}</NativeSelectOption>
          {keys.map((note) => (
            <NativeSelectOption key={note} value={note}>
              {note}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </>
  );
}

function AttachmentDialog(props: FilesProps & { files: SongFiles; remove?: SongAttachment }) {
  const t = useTranslations('Songs');
  const { song, remove } = props;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const label = remove ? t('attachment_remove', { name: remove.name }) : t('attachment_add');

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const change = attachmentChangeSchema.safeParse({
      revisionId: song.revisionId,
      ...(remove ? { type: 'remove', id: remove.id } : fields),
    });
    if (!change.success) {
      setError(t(fields.type === 'link' ? 'attachment_invalid_link' : 'attachment_invalid_file'));
      return;
    }
    setPending(true);
    setError(undefined);
    const result = await props.files.change(change.data).catch(() => 'failed' as const);
    setPending(false);
    if (result === 'ok') {
      setOpen(false);
    } else if (result === 'full') {
      setError(t('attachment_full', { count: maxAttachments }));
    } else if (result === 'invalid') {
      setError(t(change.data.type === 'file' ? 'attachment_invalid_file' : 'missing_record'));
    } else {
      setError(t(result));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          setOpen(next);
          setError(undefined);
        }
      }}
    >
      <DialogTrigger asChild>
        {remove ? (
          <Button size="icon" variant="ghost" aria-label={label} title={label}>
            <Trash2Icon aria-hidden="true" />
          </Button>
        ) : (
          <Button variant="link" className="px-0">
            <PlusIcon aria-hidden="true" />
            {label}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {song.title} ·{' '}
            {t('arrangement_revision', { name: song.arrangement, revision: song.revision })}
            <span className="mt-1 block">
              {t(remove ? 'attachment_remove_hint' : 'attachment_add_hint')}
            </span>
          </DialogDescription>
        </DialogHeader>
        <form data-unsaved="true" className="grid gap-4" onSubmit={submit}>
          {!remove && (
            <fieldset disabled={pending} className="grid min-w-0 gap-3">
              <AttachmentFields performanceKey={props.performanceKey} />
            </fieldset>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={pending}>
                {t('cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" variant={remove ? 'destructive' : 'default'} loading={pending}>
              {t(remove ? 'attachment_confirm_remove' : 'attachment_add')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const icons = { pdf: FileTextIcon, audio: FileAudioIcon, link: ExternalLinkIcon };

// A downloaded file is reached through an object URL rather than the network.
// Keep the anchor in its own component: a ref callback rebuilt on every render
// would revoke and remint that URL each time the surrounding list re-renders.
function AttachmentLink(props: {
  file?: Blob;
  href?: string;
  className: string;
  children: React.ReactNode;
}) {
  const link = (element: HTMLAnchorElement | null) => {
    const url = element && props.file ? URL.createObjectURL(props.file) : undefined;
    if (element && url) {
      element.href = url;
    }
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  };
  return (
    <a
      className={props.className}
      href={props.href}
      ref={link}
      target="_blank"
      rel="noopener noreferrer"
    >
      {props.children}
    </a>
  );
}

function AttachmentList(props: FilesProps & { items: SongAttachment[] }) {
  const t = useTranslations('Songs');
  return (
    <ul className="grid min-w-0 gap-1">
      {props.items.map((item) => {
        const { source } = item;
        const Icon = icons[source.kind];
        const local = props.download?.get(item.id);
        const href =
          source.kind === 'link'
            ? referenceUrl(source.url)
            : props.files?.getUrl(source.objectKey, {
                revisionId: item.revisionId,
                pin: props.pin,
              });
        const pdf = source.kind === 'pdf' && (local ?? href);
        const format = {
          pdf: t('attachment_pdf'),
          audio: t('attachment_audio'),
          link: t('attachment_link'),
        };
        return (
          <li key={item.id} className="flex min-w-0 items-center gap-1">
            <AttachmentLink
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-sm py-1 hover:bg-accent"
              href={href ?? undefined}
              file={local}
            >
              <Icon
                aria-hidden="true"
                className="size-8 shrink-0 rounded-sm bg-primary/5 p-2 text-primary"
              />
              <span className="grid min-w-0 text-label text-foreground">
                <span>{item.name}</span>
                <span className="text-caption font-normal text-subtle-foreground">
                  {format[source.kind]} · {item.key ?? t('all_keys')}
                  {source.kind === 'link' && href && <> · {new URL(href).host}</>}
                </span>
                <span className="sr-only">{t('attachment_new_tab')}</span>
              </span>
            </AttachmentLink>
            {pdf && (
              <PdfMarkup
                item={item}
                source={pdf}
                target={{ revisionId: item.revisionId, pin: props.pin }}
              />
            )}
            {props.canEdit && <AttachmentDialog {...props} remove={item} />}
          </li>
        );
      })}
    </ul>
  );
}

export function SongAttachments(props: FilesProps) {
  const t = useTranslations('Songs');
  const attachments = props.song.attachments ?? [];
  const { matching, other } = matchingAttachments(
    props.download ? attachments.filter((item) => props.download.has(item.id)) : attachments,
    props.performanceKey,
  );
  return (
    <div className="grid min-w-0 gap-1 print:hidden">
      {matching.length > 0 && <AttachmentList {...props} items={matching} />}
      {other.length > 0 && (
        <details key={props.performanceKey}>
          <summary className="min-h-target cursor-pointer py-2 text-label text-primary">
            {t('attachment_other_keys', { count: other.length, key: props.performanceKey })}
          </summary>
          <AttachmentList {...props} items={other} />
        </details>
      )}
      {props.canEdit && <AttachmentDialog {...props} />}
    </div>
  );
}

export function StagePdfs(props: {
  song: Song;
  pin?: ChartTarget['pin'];
  files?: SongFiles;
  download?: Map<string, Blob>;
}) {
  const target = { revisionId: props.song.revisionId, pin: props.pin };
  return props.song.attachments?.map((item) => {
    if (item.source.kind !== 'pdf') {
      return null;
    }
    const source =
      props.download?.get(item.id) ?? props.files?.getUrl(item.source.objectKey, target);
    return source && <PdfMarkup key={item.id} item={item} target={target} source={source} stage />;
  });
}
