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
import { ArchiveIcon, ArchiveRestoreIcon, CopyIcon, Share2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Song, SongsChange } from '../../contracts';
import { maxDetailLength } from '../../Limits';
import { Chart } from './Chart';
import { SaveError } from './SaveError';

type Save = (change: SongsChange) => Promise<boolean>;

export function Credits(props: { song: Song }) {
  const t = useTranslations('Songs');
  const { artist, language, credits, source } = props.song;
  return (
    <div className="grid gap-1 text-body-sm text-subtle-foreground empty:hidden @max-md:order-last print:text-black">
      {(artist || language) && <p>{[artist, language].filter(Boolean).join(' · ')}</p>}
      {credits && <p className="whitespace-pre-line">{credits}</p>}
      {source && (
        <p>
          {t('source')} · {source}
        </p>
      )}
    </div>
  );
}

export function Contribute(props: { song: Song; churchName: string; onSave: Save }) {
  const t = useTranslations('Songs');
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [title, setTitle] = useState(props.song.title);
  async function copy() {
    setPending(true);
    const saved = await props.onSave({
      type: 'copy',
      id: props.song.id,
      version: props.song.version,
      songId: crypto.randomUUID(),
      arrangementId: crypto.randomUUID(),
      title: title.trim(),
    });
    setPending(false);
    if (saved) {
      setOpen(false);
      setCopied(true);
    }
  }
  return (
    <Dialog open={open} onOpenChange={pending ? undefined : setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={copied}>
          <CopyIcon aria-hidden="true" />
          {t(copied ? 'copied' : 'contribute')}
        </Button>
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{t('contribute')}</DialogTitle>
          <DialogDescription>{t('copy_hint', { church: props.churchName })}</DialogDescription>
        </DialogHeader>
        <Field label={t('title')}>
          <Input
            required
            maxLength={maxDetailLength}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
          />
        </Field>
        <div className="grid gap-1">
          <p>{props.song.writer}</p>
          <Credits song={props.song} />
          <p className="text-label">
            {props.song.arrangement} · {props.song.key}
          </p>
        </div>
        <Chart chart={props.song.chart} chords />
        <SaveError />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button onClick={copy} loading={pending} disabled={!title.trim()}>
            {t('contribute')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ArchiveSong(props: { song: Song; onSave: Save; onDone: () => void }) {
  const t = useTranslations('Songs');
  const [pending, setPending] = useState(false);
  const { archived, songId, version, title } = props.song;
  const label = t(archived ? 'restore' : 'archive');
  const Icon = archived ? ArchiveRestoreIcon : ArchiveIcon;
  async function change() {
    setPending(true);
    if (await props.onSave({ type: 'archive', archived: !archived, version, songId })) {
      props.onDone();
    }
    setPending(false);
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" className="justify-start">
          <Icon aria-hidden="true" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {t(archived ? 'restore_hint' : 'archive_hint', { title })}
          </DialogDescription>
        </DialogHeader>
        <SaveError />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button loading={pending} onClick={change}>
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CopyLink(props: {
  churchName: string;
  title: string;
  getLink: () => string;
  onVerify: () => Promise<boolean>;
}) {
  const t = useTranslations('Songs');
  const [result, setResult] = useState('');
  async function copy() {
    if (!(await props.onVerify())) {
      return;
    }
    const url = props.getLink();
    try {
      await navigator.clipboard.writeText(url);
      setResult(t('link_copied'));
    } catch {
      setResult(url);
    }
  }
  return (
    <Dialog
      onOpenChange={() => {
        setResult('');
      }}
    >
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={t('share')} title={t('share')}>
          <Share2Icon aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{t('share_hint', { church: props.churchName })}</DialogDescription>
        </DialogHeader>
        {result && <output className="text-body-sm select-all">{result}</output>}
        <SaveError />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('close')}</Button>
          </DialogClose>
          <Button onClick={copy}>{t('copy_link')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
