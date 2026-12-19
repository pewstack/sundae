import { Alert, AlertTitle } from '@sundae/ui-web/components/alert';
import { Badge } from '@sundae/ui-web/components/badge';
import { Button } from '@sundae/ui-web/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/ui-web/components/dialog';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/ui-web/components/popover';
import { Status } from '@sundae/ui-web/components/status';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/ui-web/components/tabs';
import { Textarea } from '@sundae/ui-web/components/textarea';
import {
  LockKeyholeIcon,
  MicIcon,
  Redo2Icon,
  SlidersHorizontalIcon,
  SquareIcon,
  Undo2Icon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Chart } from './Chart';
import { unknownChords } from './EditorScore';
import { EditorSections } from './EditorSections';
import { duration, keys, transposeChord } from './Model';
import type { Arrangement, Attachment, Song } from './Model';

type Draft = Pick<Arrangement, 'name' | 'key' | 'tempo' | 'meter' | 'seconds' | 'source'> & {
  title: string;
};

function ArrangementFields(props: { draft: Draft; onChange: (changes: Partial<Draft>) => void }) {
  const t = useTranslations('SongsEditor');

  function transpose(key: string) {
    const source = props.draft.source
      .replaceAll(
        /\[([^\]\n]+)\]/gu,
        (_, chord: string) => `[${transposeChord(chord, props.draft.key, key)}]`,
      )
      .replace(/^\{key:[^}]+\}/mu, `{key: ${key}}`);
    props.onChange({ key, source });
  }
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field className="flex-1 basis-44" label={t('title')}>
        <Input
          placeholder={t('untitled')}
          value={props.draft.title}
          onChange={(event) => {
            props.onChange({ title: event.currentTarget.value });
          }}
        />
      </Field>
      <Field className="flex-1 basis-28" label={t('arrangement')}>
        <Input
          value={props.draft.name}
          onChange={(event) => {
            props.onChange({ name: event.currentTarget.value });
          }}
        />
      </Field>
      <Popover>
        <PopoverTrigger asChild>
          <Button className="min-h-11 max-sm:gap-1 max-sm:px-2" variant="outline">
            <SlidersHorizontalIcon aria-hidden="true" />
            {t('summary', props.draft)}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label={t('arrangement')}>
          <Field label={t('key')} description={t('transpose')}>
            <NativeSelect
              value={props.draft.key}
              onChange={(event) => {
                transpose(event.currentTarget.value);
              }}
            >
              {keys.map((key) => (
                <option key={key}>{key}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t('tempo')}>
            <Input
              type="number"
              min={30}
              max={300}
              value={props.draft.tempo || ''}
              onChange={(event) => {
                props.onChange({ tempo: Number(event.currentTarget.value) });
              }}
            />
          </Field>
          <Field label={t('meter')}>
            <NativeSelect
              value={props.draft.meter}
              onChange={(event) => {
                props.onChange({ meter: event.currentTarget.value });
              }}
            >
              {['2/4', '3/4', '4/4', '6/8', '9/8', '12/8'].map((meter) => (
                <option key={meter}>{meter}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t('duration', { time: duration(props.draft.seconds) })}>
            <Input
              type="number"
              min={1}
              value={props.draft.seconds || ''}
              onChange={(event) => {
                props.onChange({ seconds: Number(event.currentTarget.value) });
              }}
            />
          </Field>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function invalidTiming(draft: Draft) {
  return draft.tempo < 30 || draft.tempo > 300 || draft.seconds < 1;
}

type Issue = 'conflict' | 'recovery' | 'failed';

function SyncIssue(props: {
  issue: Issue;
  deviceCopy?: string;
  onRecover: (source: string) => void;
  onResolve: () => void;
}) {
  const t = useTranslations('SongsEditor');
  return (
    <Alert variant={props.issue === 'failed' ? 'destructive' : 'warning'}>
      <AlertTitle>{t(props.issue)}</AlertTitle>
      <p>{t(`${props.issue}_hint`)}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {props.deviceCopy && props.issue === 'recovery' && (
          <Button
            variant="outline"
            onClick={() => {
              if (props.deviceCopy) {
                props.onRecover(props.deviceCopy);
              }
            }}
          >
            {t('recover')}
          </Button>
        )}
        <Button variant="outline" onClick={props.onResolve}>
          {t(`${props.issue}_action`)}
        </Button>
      </div>
    </Alert>
  );
}

function EditorTools(props: {
  recording: boolean;
  onRecord: () => void;
  takes: Attachment[];
  step: number;
  onStep: (step: number) => void;
  last: number;
}) {
  const t = useTranslations('SongsEditor');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant={props.recording ? 'destructive' : 'secondary'} onClick={props.onRecord}>
        {props.recording ? <SquareIcon aria-hidden="true" /> : <MicIcon aria-hidden="true" />}
        {props.recording ? t('stop') : t('record')}
      </Button>
      {props.recording && <Status variant="destructive">{t('simulated')}</Status>}
      {props.takes.map((take) => (
        <Badge key={take.id} variant="outline">
          <LockKeyholeIcon aria-hidden="true" />
          {take.name} · {t('private')}
        </Badge>
      ))}
      <div className="ms-auto flex">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('undo')}
          disabled={props.step === 0}
          onClick={() => {
            props.onStep(props.step - 1);
          }}
        >
          <Undo2Icon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('redo')}
          disabled={props.step === props.last}
          onClick={() => {
            props.onStep(props.step + 1);
          }}
        >
          <Redo2Icon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function Editor(props: {
  song: Song;
  arrangement: Arrangement;
  library: string;
  state?: Issue;
  onSave: (song: Song, publish: boolean) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('SongsEditor');
  const original = props.arrangement;
  const initial: Draft = {
    title: props.song.title,
    name: original.name,
    key: original.key,
    tempo: original.tempo,
    seconds: original.seconds,
    meter: original.meter,
    ...original.draftInfo,
    source: original.draft ?? original.source,
  };
  const [history, setHistory] = useState([initial]);
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState('write');
  const [issue, setIssue] = useState(props.state);
  const [recording, setRecording] = useState(false);
  const [files, setFiles] = useState(props.song.files);
  const draft = history[step] ?? initial;
  const [deviceCopy, setDeviceCopy] = useState(() => {
    if (original.deviceCopy || !issue || issue === 'failed') {
      return original.deviceCopy;
    }
    return `${initial.source}\n{comment: ${t('phone_cue')}}`;
  });
  const unknown = unknownChords(draft.source);
  const version = (original.revisions.at(-1)?.version ?? 0) + 1;
  const takes = files.filter(
    (file) =>
      file.kind === 'audio' &&
      file.private &&
      (!file.arrangementId || file.arrangementId === original.id),
  );
  const invalid = invalidTiming(draft);
  const blocked = Boolean(issue) || recording || invalid || !draft.name.trim();
  const ready = Boolean(draft.source.replaceAll(/\{[^}]*\}/gu, '').trim() && draft.title.trim());

  function edit(changes: Partial<Draft>) {
    setHistory([...history.slice(0, step + 1), { ...draft, ...changes }]);
    setStep(step + 1);
  }

  function record() {
    if (recording) {
      const file: Attachment = {
        id: crypto.randomUUID(),
        kind: 'audio',
        name: t('take', { number: takes.length + 1 }),
        private: true,
        key: draft.key,
        arrangementId: original.id,
      };
      setFiles([...files, file]);
    }
    setRecording(!recording);
  }

  function save(publish: boolean) {
    const { source, title, ...fields } = draft;
    const name = title.trim() || t('untitled');
    const revision = { version, source, key: draft.key, author: t('you'), date: '2026-12-19' };
    const update = publish || !original.revisions.length;
    const arrangement: Arrangement = {
      ...original,
      ...(update && fields),
      deviceCopy,
      source: publish ? source : original.source,
      draft: publish ? undefined : source,
      draftInfo: publish ? undefined : { title: name, ...fields },
      revisions: publish ? [...original.revisions, revision] : original.revisions,
    };
    props.onSave(
      {
        ...props.song,
        files,
        title: update ? name : props.song.title,
        submitted: props.song.submitted && !publish,
        arrangements: props.song.arrangements.map((item) =>
          item.id === original.id ? arrangement : item,
        ),
      },
      publish,
    );
  }

  function restore(source: string, key: string) {
    edit({ source, key });
    setTab('preview');
    setIssue(undefined);
  }

  return (
    <div className="grid grid-cols-1 gap-5 wrap-anywhere">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-heading-2 text-heading">{props.song.title ? t('edit') : t('new')}</h1>
          <div className="flex flex-wrap items-center gap-2 text-body-sm text-subtle-foreground">
            {props.library}
            {!issue && <Status variant="success">{t('saved')}</Status>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1 sm:gap-2 max-sm:[&>button]:min-h-11 max-sm:[&>button]:px-1.5">
          <Button variant="ghost" onClick={props.onCancel}>
            {t('cancel')}
          </Button>
          <Button
            variant={ready ? 'outline' : 'default'}
            disabled={blocked}
            onClick={() => {
              save(false);
            }}
          >
            {t('save')}
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button disabled={blocked || !ready}>{t('publish')}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('publish_title', { version })}</DialogTitle>
                <DialogDescription>
                  {t('publish_hint', { library: props.library })}
                </DialogDescription>
              </DialogHeader>
              <div>
                <h2 className="text-heading-3">{draft.title}</h2>
                <p className="text-body-sm text-subtle-foreground">
                  {draft.name} · {t('summary', draft)}
                </p>
              </div>
              <Chart source={draft.source} from={draft.key} />
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{t('cancel')}</Button>
                </DialogClose>
                <Button
                  onClick={() => {
                    save(true);
                  }}
                >
                  {t('publish')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </header>
      {issue && (
        <SyncIssue
          issue={issue}
          deviceCopy={deviceCopy}
          onRecover={(source) => {
            restore(source, draft.key);
          }}
          onResolve={() => {
            if (issue === 'conflict') {
              setTab('versions');
            }
            setIssue(undefined);
          }}
        />
      )}
      <ArrangementFields draft={draft} onChange={edit} />
      {invalid && <Alert variant="warning">{t('numbers')}</Alert>}
      <EditorTools
        recording={recording}
        onRecord={record}
        takes={takes}
        step={step}
        onStep={setStep}
        last={history.length - 1}
      />
      {unknown.length > 0 && (
        <Alert variant="warning">{t('unknown', { symbols: unknown.join(', ') })}</Alert>
      )}
      <Tabs value={tab} onValueChange={setTab} className="gap-2 border-t border-border">
        <TabsList aria-label={t('edit')}>
          {['write', 'source', 'preview', 'versions'].map((name) => (
            <TabsTrigger key={name} value={name}>
              {t(name)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="write">
          <EditorSections
            songKey={draft.key}
            source={draft.source}
            onChange={(source) => {
              edit({ source });
            }}
          />
        </TabsContent>
        <TabsContent value="source">
          <Field label={t('source')} description={t('source_hint')}>
            <Textarea
              className="font-mono"
              rows={16}
              spellCheck={false}
              value={draft.source}
              onChange={(event) => {
                edit({ source: event.currentTarget.value });
              }}
            />
          </Field>
        </TabsContent>
        <TabsContent value="preview">
          <h2 className="sr-only">{t('preview')}</h2>
          {draft.source ? <Chart source={draft.source} from={draft.key} /> : <p>{t('empty')}</p>}
        </TabsContent>
        <TabsContent value="versions">
          <h2 className="sr-only">{t('versions')}</h2>
          <p className="mb-3 text-body-sm text-subtle-foreground">{t('version_hint')}</p>
          {deviceCopy && (
            <details className="mb-3 rounded-md bg-muted p-3" open>
              <summary className="cursor-pointer text-label text-primary">{t('phone')}</summary>
              <div className="mt-3 grid justify-items-start gap-3">
                <Chart source={deviceCopy} from={draft.key} />
                <Button
                  variant="outline"
                  onClick={() => {
                    setDeviceCopy(draft.source);
                    restore(deviceCopy, draft.key);
                  }}
                >
                  {t('restore')}
                </Button>
              </div>
            </details>
          )}
          {original.revisions.length === 0 && <p>{t('unpublished')}</p>}
          {original.revisions.toReversed().map((revision) => (
            <div
              key={revision.version}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3"
            >
              <div>
                <h2 className="text-heading-4">
                  {t('revision', { version: revision.version, key: revision.key })}
                </h2>
                <p className="text-body-sm text-subtle-foreground">
                  {revision.author} · {revision.date}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  restore(revision.source, revision.key);
                }}
              >
                {t('restore')}
              </Button>
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
