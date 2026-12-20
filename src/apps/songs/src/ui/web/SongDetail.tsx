import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Switch } from '@sundae/design-system/components/switch';
import { ArrowLeftIcon, CopyIcon, LinkIcon, PrinterIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { shapesFor, transposeChart } from '../../Chart';
import type { Key } from '../../Chart';
import type { SongsNavigation } from '../../contracts';
import type { Setlist, Song } from '../../Library';
import { Chart, Cover, KeySelect } from './Chart';
import { Recording } from './Recording';
import { SongEditor } from './SongEditor';
import { Stage } from './Stage';

type Selection = { id: string; song: Song; key: Key };

function Contribute(props: { song: Song; onCopy: (copy: Song) => void }) {
  const t = useTranslations('Songs');
  const [copied, setCopied] = useState(false);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={copied}>
          <CopyIcon aria-hidden="true" />
          {t(copied ? 'copied' : 'contribute')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{props.song.title}</DialogTitle>
        <DialogDescription>{t('copy_hint')}</DialogDescription>
        <p>{props.song.writer}</p>
        <Chart chart={props.song.chart} chords />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('cancel')}</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button
              onClick={() => {
                props.onCopy({ ...props.song, id: crypto.randomUUID(), revision: 1 });
                setCopied(true);
              }}
            >
              {t('contribute')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CopyLink(props: { getLink: () => string }) {
  const t = useTranslations('Songs');
  const [result, setResult] = useState('');
  return (
    <Dialog
      onOpenChange={() => {
        setResult('');
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="icon"
          className="size-11"
          variant="ghost"
          aria-label={t('share')}
          title={t('share')}
        >
          <LinkIcon aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t('share')}</DialogTitle>
        <DialogDescription>{t('share_hint')}</DialogDescription>
        {result && <output className="text-body-sm">{result}</output>}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('close')}</Button>
          </DialogClose>
          <Button
            onClick={async () => {
              const url = props.getLink();
              try {
                await navigator.clipboard.writeText(url);
                setResult(t('link_copied'));
              } catch {
                setResult(url);
              }
            }}
          >
            {t('copy_link')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SongDetail(props: {
  active: Selection;
  items: Selection[];
  set?: Setlist;
  draft: boolean;
  sample?: Song;
  onSelect: (id?: string) => void;
  onSaveKey?: (key: Key) => void;
  onEdit?: (song: Song) => void;
  onCopy?: (copy: Song) => void;
  getLink?: SongsNavigation['getLink'];
}) {
  const t = useTranslations('Songs');
  const { song, id } = props.active;
  const [preview, setPreview] = useState<Key>();
  const key = preview ?? props.active.key;
  const [capo, setCapo] = useState(0);
  const [chords, setChords] = useState(true);
  const shapes = shapesFor(key, capo);
  const changed = key !== props.active.key;

  return (
    <article className="@container grid min-w-0 content-start gap-3 @3xl/workspace:gap-5 print:text-black">
      <Button
        variant="link"
        className="w-fit px-0 @3xl/workspace:hidden print:hidden"
        onClick={() => {
          props.onSelect();
        }}
      >
        <ArrowLeftIcon aria-hidden="true" />
        {props.set?.title ?? t('back')}
      </Button>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="print:hidden">
          <Cover id={song.id} large />
        </div>
        <div className="min-w-0 flex-1 basis-36">
          <h2 className="text-heading-2 text-heading print:text-black">{song.title}</h2>
          {song.writer && <p className="text-body-sm text-subtle-foreground">{song.writer}</p>}
          <p className="mt-1 text-caption text-subtle-foreground">
            {t('metadata', {
              name: song.arrangement,
              key: props.active.key,
              tempo: song.tempo,
              revision: song.revision,
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center print:hidden">
          {props.onEdit && <SongEditor song={song} draft={props.draft} onSave={props.onEdit} />}
          {props.getLink && (
            <CopyLink getLink={() => props.getLink?.({ song: id, set: props.set?.id }) ?? ''} />
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            title={t('print')}
            aria-label={t('print')}
            onClick={() => {
              window.print();
            }}
          >
            <PrinterIcon aria-hidden="true" />
          </Button>
          <Stage
            items={props.items}
            selected={id}
            performanceKey={key}
            chords={chords}
            capo={capo}
            inSet={Boolean(props.set)}
            onSelect={props.onSelect}
          />
        </div>
      </div>
      {props.sample && (
        <Recording id={song.id} originalKey={props.sample.key} performanceKey={key} />
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 print:hidden">
        <Label>
          {t('key')}
          <KeySelect label={t('key')} value={key} onChange={setPreview} />
        </Label>
        <Label>
          {t('capo')}
          <NativeSelect
            aria-label={t('capo')}
            value={capo}
            onChange={(event) => {
              setCapo(Number(event.target.value));
            }}
          >
            {Array.from({ length: 12 }, (_, fret) => (
              <NativeSelectOption key={fret} value={fret}>
                {fret}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        <Label>
          <Switch checked={chords} onCheckedChange={setChords} />
          {t('show_chords')}
        </Label>
        {props.onCopy && <Contribute song={song} onCopy={props.onCopy} />}
      </div>
      <output className="text-label text-primary print:text-black">
        {t('part', { shapes, capo, key })}
      </output>
      {changed && (
        <div className="flex flex-wrap items-center gap-3 rounded-sm bg-muted px-3 py-2 print:hidden">
          <p className="min-w-0 flex-1 basis-44 text-body-sm">
            {props.set?.title && props.onSaveKey
              ? t('set_key_hint', { title: props.set.title })
              : t('preview_hint')}
          </p>
          <Button
            variant="ghost"
            onClick={() => {
              setPreview(undefined);
            }}
          >
            {t('reset')}
          </Button>
          {props.onSaveKey && (
            <Button
              onClick={() => {
                props.onSaveKey?.(key);
                setPreview(undefined);
              }}
            >
              {t(props.set?.title ? 'save_set_key' : 'save_key')}
            </Button>
          )}
        </div>
      )}
      <Chart chart={transposeChart(song.chart, { from: song.key, to: shapes })} chords={chords} />
    </article>
  );
}
