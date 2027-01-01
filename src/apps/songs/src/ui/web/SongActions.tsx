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
import { ArchiveIcon, ArchiveRestoreIcon, Share2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Song, SongsChange } from '../../contracts';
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
  collection?: boolean;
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
          <DialogDescription>
            {t(props.collection ? 'collection_share_hint' : 'share_hint', {
              church: props.churchName,
            })}
          </DialogDescription>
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
