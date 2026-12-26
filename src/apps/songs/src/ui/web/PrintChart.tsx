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
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { DownloadIcon, PrinterIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { lyrics, shapesFor } from '../../Chart';
import type { Key } from '../../Chart';
import { exportChordPro } from '../../ChartFile';
import { chartSections } from '../../ChordPro';
import type { Song } from '../../contracts';
import { orderedSections } from '../../Sequence';
import { SaveError } from './SaveError';

type ChartAction = {
  song: Song;
  onVerify: () => Promise<boolean>;
};

export function ExportChart(props: ChartAction & { children?: React.ReactNode }) {
  const t = useTranslations('Songs');
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    const allowed = await props.onVerify();
    setBusy(false);
    if (!allowed) {
      return;
    }
    const source = exportChordPro(props.song);
    const url = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.download = `${props.song.title || t('untitled')} - ${props.song.arrangement}.cho`;
    anchor.href = url;
    anchor.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
  return (
    <Button
      variant="ghost"
      size={props.children ? 'default' : 'icon'}
      className={props.children ? 'min-h-12 w-full justify-start gap-2 px-0 text-start' : 'size-11'}
      title={t('export_chordpro')}
      aria-label={props.children ? undefined : t('export_chordpro')}
      loading={busy}
      onClick={download}
    >
      {props.children}
      {props.children && <span className="sr-only">{t('export_chordpro')}</span>}
      <DownloadIcon aria-hidden="true" />
    </Button>
  );
}

type PrintPart = ChartAction & {
  sequence?: readonly number[];
  performanceKey: Key;
  capo: number;
  chords: boolean;
  large: boolean;
};

// The browser determines the final page breaks. Account for wrapped lines and long credits.
function estimatedHeight(part: PrintPart) {
  const lineHeight = (part.chords ? 49 : 31) * (part.large ? 1.4 : 1);
  const columns = part.large ? 47 : 67;
  let height = 0;
  for (const line of part.song.credits.split('\n')) {
    height += Math.ceil(line.length / 80) * 22;
  }
  for (const section of orderedSections(chartSections(part.song.chart), part.sequence)) {
    height += 40;
    for (const line of section.lines) {
      const length = part.chords ? line.length : lyrics(line).length;
      height += Math.ceil(length / columns) * lineHeight;
    }
  }
  return height;
}

export function PrintChart(props: PrintPart) {
  const t = useTranslations('Songs');
  const [paper, setPaper] = useState<'A4' | 'letter'>('A4');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const verifiedRevision = useRef<string | null>(null);
  const shapes = shapesFor(props.performanceKey, props.capo);
  const needsReview = open && estimatedHeight(props) > (paper === 'A4' ? 850 : 780);

  return (
    <Dialog open={open} onOpenChange={busy ? undefined : setOpen}>
      <style>{`@page { size: ${paper}; margin: 14mm; }`}</style>
      <DialogTrigger asChild>
        <Button
          ref={trigger}
          data-revision-id={props.song.revisionId}
          variant="ghost"
          size="icon"
          title={t('print')}
          aria-label={t('print')}
        >
          <PrinterIcon aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent
        data-private=""
        onCloseAutoFocus={() => {
          const revisionId = verifiedRevision.current;
          verifiedRevision.current = null;
          // The chart can change or unmount before the dialog finishes closing.
          if (revisionId && revisionId === trigger.current?.dataset.revisionId) {
            window.print();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('print')}</DialogTitle>
          <DialogDescription>{t('print_hint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1">
          <h3 className="text-heading-4">{props.song.title || t('untitled')}</h3>
          <p className="text-body-sm">
            {props.song.arrangement} · {props.chords ? t('chart') : t('lyrics_only')} ·{' '}
            {props.large ? t('large') : t('standard_text')}
          </p>
          <p className="text-label text-primary">
            {t('part', { shapes, capo: props.capo, key: props.performanceKey })}
          </p>
        </div>
        <Field label={t('paper_size')}>
          <NativeSelect
            value={paper}
            onChange={(event) => {
              setPaper(event.target.value === 'letter' ? 'letter' : 'A4');
            }}
          >
            <NativeSelectOption value="A4">{t('paper_a4')}</NativeSelectOption>
            <NativeSelectOption value="letter">{t('paper_letter')}</NativeSelectOption>
          </NativeSelect>
        </Field>
        {needsReview && <Alert variant="warning">{t('print_overflow')}</Alert>}
        <SaveError />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const allowed = await props.onVerify();
              setBusy(false);
              if (allowed) {
                verifiedRevision.current = props.song.revisionId;
                setOpen(false);
              }
            }}
          >
            <PrinterIcon aria-hidden="true" />
            {t('print_preview')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
