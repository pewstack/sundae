import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@sundae/ui-web/components/accordion';
import { Alert } from '@sundae/ui-web/components/alert';
import { Button } from '@sundae/ui-web/components/button';
import { Checkbox } from '@sundae/ui-web/components/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@sundae/ui-web/components/dialog';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { Label } from '@sundae/ui-web/components/label';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import { EyeIcon, FileIcon, LinkIcon, LockKeyholeIcon, SendIcon, UnlinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Chart } from './Chart';
import type { Attachment, Part, Song } from './Model';
import { Credits, usePartSelection, SelectionHeader, shareable } from './SharingParts';
import type { MusicSelection } from './SharingParts';

type PreviewPart = Part & { number: number; source: string; attachments: Attachment[] };

function ChartPreview(props: { part: PreviewPart }) {
  return (
    <Chart
      source={props.part.source}
      from={props.part.arrangement.key}
      to={props.part.concert}
      size={16}
    />
  );
}

function PartSummary(props: { part: Part }) {
  return (
    <div className="grid gap-1">
      <h3 className="text-heading-4 text-heading">
        {props.part.song.title} · {props.part.arrangement.name} · {props.part.concert}
      </h3>
      <Credits song={props.part.song} />
    </div>
  );
}

function LinkPreview(props: {
  revoked: boolean;
  name: string;
  parts: PreviewPart[];
  active: boolean;
}) {
  const t = useTranslations('SongsAccess');
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <EyeIcon aria-hidden="true" />
          {t(props.active ? 'open_link' : 'preview')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t(props.revoked ? 'denied' : 'guest_view')}</DialogTitle>
        <DialogDescription>
          {props.revoked ? t('denied_description') : t('read_only', { name: props.name })}
        </DialogDescription>
        {!props.revoked &&
          props.parts.map((part) => (
            <section key={part.number} className="grid gap-4 border-t border-border pt-4">
              <PartSummary part={part} />
              <ChartPreview part={part} />
              {part.attachments.map((file) => (
                <p className="flex items-center gap-2 text-label" key={file.id}>
                  <FileIcon aria-hidden="true" className="size-4 shrink-0" />
                  {file.name}
                </p>
              ))}
            </section>
          ))}
        <DialogClose asChild>
          <Button variant="outline">{t('close')}</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function ReviewPart(props: {
  part: PreviewPart & {
    allowed: boolean;
    available: Attachment[];
    included: boolean;
    handleInclude: (checked: boolean | 'indeterminate') => void;
  };
  editing: boolean;
  selectable: boolean;
  contributing: boolean;
  files: string[];
  onChange: (files: string[]) => void;
}) {
  const t = useTranslations('SongsAccess');
  const {
    song,
    number,
    attachments: chosen,
    available,
    included,
    allowed,
    handleInclude,
  } = props.part;
  const attachments = props.editing ? available : chosen;
  return (
    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-border pt-3">
      <div className="flex items-center gap-3">
        {props.selectable && (
          <Checkbox
            aria-label={t('include', { title: song.title, number })}
            checked={included && allowed}
            disabled={!allowed}
            onCheckedChange={handleInclude}
          />
        )}
        <PartSummary part={props.part} />
      </div>
      {!allowed && (
        <Alert variant="warning">{t(shareable(song) ? 'unpublished' : 'restricted')}</Alert>
      )}
      {allowed && included && (
        <div className="grid grid-cols-1 gap-1">
          <Accordion
            type="single"
            collapsible
            defaultValue={props.contributing ? 'chart' : undefined}
          >
            <AccordionItem value="chart">
              <AccordionTrigger>{t('chart')}</AccordionTrigger>
              <AccordionContent>
                <ChartPreview part={props.part} />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          {attachments.map((file) => {
            const id = `${number}:${file.id}`;
            if (file.restricted || (file.private && !props.contributing)) {
              return (
                <p
                  key={id}
                  className="flex items-center gap-2 py-2 text-caption text-subtle-foreground"
                >
                  <LockKeyholeIcon aria-hidden="true" className="size-4 shrink-0" />
                  {file.name} · {t(file.private ? 'private' : 'excluded')}
                </p>
              );
            }
            return props.editing ? (
              <Label key={id}>
                <Checkbox
                  checked={props.files.includes(id)}
                  onCheckedChange={(checked) => {
                    props.onChange(
                      checked ? [...props.files, id] : props.files.filter((item) => item !== id),
                    );
                  }}
                />
                {[file.name, file.key].filter(Boolean).join(' · ')}
              </Label>
            ) : (
              <p key={id} className="text-label">
                {file.name}
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}

function contributionCopy(part: PreviewPart): Song {
  return {
    ...part.song,
    id: crypto.randomUUID(),
    collections: [],
    favorite: false,
    submitted: true,
    tags: [],
    arrangements: [
      {
        ...part.arrangement,
        draft: undefined,
        draftInfo: undefined,
        deviceCopy: undefined,
        source: part.source,
        revisions: [],
      },
    ],
    files: part.attachments.map((file) => ({ ...file, private: false })),
  };
}

type SharingProps = MusicSelection & {
  mode?: 'contribute' | 'guest' | 'revoked';
  onContribute?: (song: Song) => void;
};

function useSharing(props: SharingProps) {
  const contributing = props.mode === 'contribute';
  const [wholeSong, setWholeSong] = useState(false);
  const [name, setName] = useState('Alex Kim');
  const [status, setStatus] = useState<'guest' | 'revoked' | 'draft' | 'submitted'>(
    props.mode === 'guest' || props.mode === 'revoked' ? props.mode : 'draft',
  );
  const [files, setFiles] = useState<string[]>([]);

  const [first] = props.parts;
  const parts = usePartSelection(
    wholeSong && first
      ? first.song.arrangements.map((arrangement) => ({
          ...first,
          arrangement,
          concert: arrangement.key,
        }))
      : props.parts,
  );
  const preview = parts.map((part) => {
    const source = (contributing ? part.arrangement.draft : undefined) ?? part.arrangement.source;
    const draft = contributing ? part.arrangement.draftInfo : undefined;
    const chart = draft
      ? {
          ...part,
          song: { ...part.song, title: draft.title },
          arrangement: { ...part.arrangement, ...draft },
          concert: draft.key,
        }
      : part;
    const available = part.song.files.filter(
      (file) => !file.arrangementId || file.arrangementId === part.arrangement.id,
    );
    const allowed =
      shareable(part.song) &&
      (contributing || part.arrangement.revisions.length > 0) &&
      !!source.trim();
    const attachments = available.filter(
      (file) =>
        !file.restricted &&
        (contributing || !file.private) &&
        files.includes(`${part.number}:${file.id}`),
    );
    return { ...chart, source, allowed, available, attachments };
  });
  const selected = preview.filter((part) => part.allowed && part.included);
  const ready = selected.length > 0 && (contributing || Boolean(name.trim()));
  const active = status === 'guest';
  const revoked = status === 'revoked';
  const editing = status === 'draft';

  function submit() {
    if (contributing && selected[0]) {
      props.onContribute?.(contributionCopy(selected[0]));
      setStatus('submitted');
    } else {
      setStatus('guest');
    }
  }

  return {
    contributing,
    wholeSong,
    setWholeSong,
    name,
    setName,
    setStatus,
    files,
    setFiles,
    first,
    preview,
    selected,
    ready,
    active,
    revoked,
    editing,
    handleSubmit: submit,
  };
}

function ShareTarget(props: { selection: ReturnType<typeof useSharing>; set: boolean }) {
  const t = useTranslations('SongsAccess');
  const {
    contributing,
    wholeSong,
    setWholeSong,
    name,
    setName,
    setStatus,
    setFiles,
    first,
    selected,
    active,
    revoked,
    editing,
  } = props.selection;
  return contributing ? (
    <Alert variant={editing ? 'info' : 'success'}>
      {t(editing ? 'copy_explanation' : 'submitted')}
    </Alert>
  ) : (
    <>
      {editing ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('guest')} description={t('no_account')}>
            <Input
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </Field>
          {!props.set && first && first.song.arrangements.length > 1 && (
            <Field label={t('scope')}>
              <NativeSelect
                value={wholeSong ? 'song' : 'arrangement'}
                onChange={(event) => {
                  setWholeSong(event.target.value === 'song');
                  setFiles([]);
                }}
              >
                <option value="arrangement">{first.arrangement.name}</option>
                <option value="song">{t('whole_song')}</option>
              </NativeSelect>
            </Field>
          )}
        </div>
      ) : (
        <Alert variant={revoked ? 'warning' : 'success'}>
          {t(revoked ? 'revoked' : 'active', { name })}
        </Alert>
      )}
      {!editing && (
        <div className="flex flex-wrap items-end gap-3">
          {active && (
            <Field className="grow" label={t('sample_link')}>
              <Input
                readOnly
                value="https://songs.example/g/7n5p"
                onFocus={(event) => {
                  event.target.select();
                }}
              />
            </Field>
          )}
          <LinkPreview parts={selected} name={name} active revoked={revoked} />
          {active && (
            <Button
              variant="destructive-ghost"
              onClick={() => {
                setStatus('revoked');
              }}
            >
              <UnlinkIcon aria-hidden="true" />
              {t('revoke')}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

export function Sharing(props: SharingProps) {
  const t = useTranslations('SongsAccess');
  const selection = useSharing(props);
  const {
    contributing,
    name,
    files,
    setFiles,
    preview,
    selected,
    ready,
    revoked,
    editing,
    handleSubmit,
  } = selection;
  return (
    <div className="grid grid-cols-1 gap-5 wrap-anywhere">
      <SelectionHeader {...props} title={t(contributing ? 'contribute' : 'share_music')} />
      <ShareTarget selection={selection} set={!!props.setName} />
      {!revoked && (
        <section>
          <h2 className="text-heading-3 text-heading">
            {t(contributing ? 'review_copy' : 'contents')}
          </h2>
          {(editing ? preview : selected).map((part) => (
            <ReviewPart
              key={part.number}
              part={part}
              editing={editing}
              selectable={editing && !!props.setName}
              contributing={contributing}
              files={files}
              onChange={setFiles}
            />
          ))}
        </section>
      )}
      {editing && (
        <p className="flex items-start gap-2 text-body-sm text-subtle-foreground">
          <LockKeyholeIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t(contributing ? 'kept_private' : 'privacy')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={props.onClose}>
          {t(editing ? 'cancel' : 'done')}
        </Button>
        {ready && editing && !contributing && (
          <LinkPreview parts={selected} name={name} active={false} revoked={false} />
        )}
        {editing && (
          <Button onClick={handleSubmit} disabled={!ready}>
            {contributing ? <SendIcon aria-hidden="true" /> : <LinkIcon aria-hidden="true" />}
            {t(contributing ? 'submit' : 'create_link')}
          </Button>
        )}
      </div>
    </div>
  );
}
