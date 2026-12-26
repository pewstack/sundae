import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Textarea } from '@sundae/design-system/components/textarea';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FilePenLineIcon,
  HighlighterIcon,
  PenIcon,
  Trash2Icon,
  TypeIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react';
import type * as PdfLibrary from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import { use, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { clamp, maxNoteLength, maxStrokePoints, pagePoint } from '../../Annotations';
import type { Annotation, PageMark, Point } from '../../Annotations';
import type { ChartTarget, SongAttachment } from '../../contracts';
import { AnnotationContext, InkPicker, inks, useAnnotationSave } from './AnnotationLayer';
import { pdfAssets } from './PdfAssets';

type PdfProps = {
  item: SongAttachment;
  source: Blob | string;
  target: ChartTarget;
  stage?: boolean;
};
type PageAnnotation = Annotation & { mark: PageMark };
type Draft = { mark: PageMark; existing?: PageAnnotation };

async function loadPdfLibrary(renderer: string): Promise<typeof PdfLibrary> {
  const library: typeof PdfLibrary = await import(/* webpackIgnore: true */ renderer);
  return library;
}

function usePdf(source: PdfProps['source']) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>();
  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | undefined;
    async function open() {
      try {
        const { renderer, worker } = pdfAssets();
        const library = await loadPdfLibrary(renderer);
        const file =
          typeof source === 'string' ? { url: source } : { data: await source.arrayBuffer() };
        if (cancelled) {
          return;
        }
        library.GlobalWorkerOptions.workerSrc = worker;
        task = library.getDocument({ ...file, useWasm: false, maxImageSize: 24_000_000 });
        const result = await task.promise;
        if (!cancelled) {
          setPdf(result);
        }
      } catch {
        if (!cancelled) {
          setPdf(null);
        }
      }
    }
    void open();
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [source]);
  return pdf;
}

function PdfSheet(props: { pdf: PDFDocumentProxy; page: number; children: React.ReactNode }) {
  const t = useTranslations('Songs');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState<boolean>();
  const { pdf, page } = props;
  useEffect(() => {
    let cancelled = false;
    let task: RenderTask | undefined;
    async function draw() {
      try {
        const sheet = await pdf.getPage(page);
        const element = canvas.current;
        if (!element || cancelled) {
          return;
        }
        const size = sheet.getViewport({ scale: 1 });
        const viewport = sheet.getViewport({ scale: 2400 / Math.max(size.width, size.height) });
        element.width = viewport.width;
        element.height = viewport.height;
        task = sheet.render({ canvas: element, viewport });
        await task.promise;
        if (!cancelled) {
          setReady(true);
          sheet.cleanup();
        }
      } catch {
        if (!cancelled) {
          setReady(false);
        }
      }
    }
    void draw();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, page]);
  return (
    <div className="@container relative">
      {ready === false && <p role="alert">{t('pdf_error')}</p>}
      {ready === undefined && <output>{t('loading')}</output>}
      <canvas
        ref={canvas}
        hidden={!ready}
        className="w-full"
        aria-label={t('pdf_page', { number: page })}
      />
      {ready && props.children}
    </div>
  );
}

function OverlayMark(props: { mark: PageMark }) {
  const { mark } = props;
  const color = inks[mark.color];
  if (mark.kind === 'text') {
    const [x, y] = mark.point;
    return (
      <span
        className="absolute max-w-[42%] border-s-[0.5cqw] bg-white/90 px-[0.5cqw] text-[2.4cqw] leading-tight font-bold whitespace-pre-wrap text-black"
        style={{
          borderColor: color,
          left: `${x / 100}%`,
          top: `${y / 100}%`,
          transform: `translate(-${x / 100}%, -${y / 100}%)`,
        }}
      >
        {mark.text || '＋'}
      </span>
    );
  }
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full"
      viewBox="0 0 10000 10000"
      preserveAspectRatio="none"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={mark.kind === 'highlight' ? 230 : 38}
        opacity={mark.kind === 'highlight' ? 0.4 : 1}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={mark.points.map((point) => point.join(',')).join(' ')}
      />
    </svg>
  );
}

function MarkSurface(props: {
  items: PageAnnotation[];
  draft?: Draft;
  onChange: (mark: PageMark) => void;
}) {
  const t = useTranslations('Songs');
  const { draft } = props;
  const mark = draft?.mark;
  function place(event: React.PointerEvent, start: boolean) {
    if (
      !mark ||
      !event.isPrimary ||
      (!start && !event.currentTarget.hasPointerCapture(event.pointerId))
    ) {
      return;
    }
    if (start) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const point = pagePoint(event, event.currentTarget.getBoundingClientRect());
    if (mark.kind === 'text') {
      props.onChange({ ...mark, point });
    } else if (start || mark.points.length < maxStrokePoints) {
      props.onChange({ ...mark, points: start ? [point] : [...mark.points, point] });
    }
  }
  function move(event: React.KeyboardEvent) {
    if (!mark || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      return;
    }
    event.preventDefault();
    const [x, y] = mark.kind === 'text' ? mark.point : (mark.points.at(-1) ?? [5000, 5000]);
    const step = event.shiftKey ? 500 : 100;
    const point: Point = [
      clamp(
        x + Number(event.key === 'ArrowRight') * step - Number(event.key === 'ArrowLeft') * step,
      ),
      clamp(y + Number(event.key === 'ArrowDown') * step - Number(event.key === 'ArrowUp') * step),
    ];
    if (mark.kind === 'text') {
      props.onChange({ ...mark, point });
    } else if (mark.points.length < maxStrokePoints) {
      props.onChange({ ...mark, points: [...mark.points, point] });
    }
  }
  return (
    <>
      {props.items.map(
        (item) => item.id !== draft?.existing?.id && <OverlayMark key={item.id} mark={item.mark} />,
      )}
      {mark && (
        <>
          <OverlayMark mark={mark} />
          <button
            type="button"
            aria-label={t('pdf_place')}
            className="absolute inset-0 cursor-crosshair touch-none -outline-offset-2 select-none"
            onPointerDown={(event) => {
              place(event, true);
            }}
            onPointerMove={(event) => {
              place(event, false);
            }}
            onKeyDown={move}
          />
        </>
      )}
    </>
  );
}

const tools = [
  { kind: 'text', icon: TypeIcon },
  { kind: 'pen', icon: PenIcon },
  { kind: 'highlight', icon: HighlighterIcon },
] as const;

function PdfTools(props: {
  page: number;
  attachmentId: string;
  draft?: Draft;
  items: PageAnnotation[];
  onEdit: (draft?: Draft) => void;
  target: ChartTarget;
}) {
  const t = useTranslations('Songs');
  const { draft, onEdit, page, attachmentId } = props;
  const { save, pending, error } = useAnnotationSave(props.target);
  async function submit(mark: PageMark | null) {
    if (await save(mark, draft?.existing)) {
      onEdit();
    }
  }
  if (!draft) {
    return (
      <>
        <div className="flex flex-wrap gap-1">
          {tools.map(({ kind, icon: Icon }) => (
            <Button
              key={kind}
              variant="outline"
              onClick={() => {
                const base = { page, attachmentId, color: 'red' } as const;
                onEdit({
                  mark:
                    kind === 'text'
                      ? { ...base, kind, point: [5000, 5000], text: '' }
                      : { ...base, kind, points: [] },
                });
              }}
            >
              <Icon aria-hidden="true" />
              {t(kind)}
            </Button>
          ))}
        </div>
        {!!props.items.length && (
          <div className="flex gap-1 overflow-x-auto py-1">
            {props.items.map((item, index) => (
              <Button
                key={item.id}
                variant="ghost"
                className="max-w-56 shrink-0 border-s-4"
                style={{ borderColor: inks[item.mark.color] }}
                onClick={() => {
                  onEdit({ existing: item, mark: item.mark });
                }}
              >
                <span className="truncate">
                  {t('edit_mark', { number: index + 1 })} ·{' '}
                  {item.mark.kind === 'text' ? item.mark.text : t(item.mark.kind)}
                </span>
              </Button>
            ))}
          </div>
        )}
      </>
    );
  }
  const { mark } = draft;
  return (
    <div className="grid gap-1">
      <p className="text-caption">{t('pdf_place')}</p>
      {mark.kind === 'text' && (
        <Textarea
          rows={2}
          aria-label={t('performance_note')}
          value={mark.text}
          maxLength={maxNoteLength}
          onChange={(event) => {
            onEdit({ ...draft, mark: { ...mark, text: event.target.value } });
          }}
        />
      )}
      <div className="flex flex-wrap items-center gap-1">
        <InkPicker
          color={mark.color}
          onChange={(color) => {
            onEdit({ ...draft, mark: { ...mark, color } });
          }}
        />
        {draft.existing && (
          <Button
            variant="destructive-ghost"
            size="icon"
            aria-label={t('delete_mark')}
            disabled={pending}
            onClick={() => {
              void submit(null);
            }}
          >
            <Trash2Icon aria-hidden="true" />
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => {
            onEdit();
          }}
        >
          {t('cancel')}
        </Button>
        <Button
          loading={pending}
          disabled={mark.kind === 'text' ? !mark.text.trim() : mark.points.length < 2}
          onClick={() => {
            void submit(mark.kind === 'text' ? { ...mark, text: mark.text.trim() } : mark);
          }}
        >
          {t('save_mark')}
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function PdfReader(props: PdfProps & { annotations: Annotation[] }) {
  const t = useTranslations('Songs');
  const pdf = usePdf(props.source);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [draft, setDraft] = useState<Draft>();
  const items = props.annotations.filter(
    (item): item is PageAnnotation =>
      item.revisionId === props.target.revisionId &&
      item.mark.kind !== 'note' &&
      item.mark.attachmentId === props.item.id &&
      item.mark.page === page,
  );
  if (!pdf) {
    return pdf === null ? <p role="alert">{t('pdf_error')}</p> : <output>{t('loading')}</output>;
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          aria-label={t('previous_page')}
          disabled={!!draft || page === 1}
          onClick={() => {
            setPage(page - 1);
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <output>
          {page} / {pdf.numPages}
        </output>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('next_page')}
          disabled={!!draft || page === pdf.numPages}
          onClick={() => {
            setPage(page + 1);
          }}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('zoom_out')}
          disabled={zoom <= 100}
          onClick={() => {
            setZoom(zoom - 50);
          }}
        >
          <ZoomOutIcon aria-hidden="true" />
        </Button>
        <span>{zoom}%</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('zoom_in')}
          disabled={zoom >= 300}
          onClick={() => {
            setZoom(zoom + 50);
          }}
        >
          <ZoomInIcon aria-hidden="true" />
        </Button>
      </div>
      <div className="min-w-0 overflow-auto overscroll-contain bg-muted" key={page}>
        <div className="mx-auto" style={{ width: `${zoom}%` }}>
          <PdfSheet pdf={pdf} page={page}>
            <MarkSurface
              items={items}
              draft={draft}
              onChange={(mark) => {
                setDraft({ ...draft, mark });
              }}
            />
          </PdfSheet>
        </div>
      </div>
      <div className="min-w-0">
        <PdfTools
          items={items}
          draft={draft}
          onEdit={setDraft}
          target={props.target}
          attachmentId={props.item.id}
          page={page}
        />
      </div>
    </>
  );
}

export function PdfMarkup(props: PdfProps) {
  const layer = use(AnnotationContext);
  const t = useTranslations('Songs');
  // Hold the original while open. IndexedDB returns a fresh Blob after every edit.
  const [source, setSource] = useState<PdfProps['source']>();
  if (!layer) {
    return null;
  }
  const label = t('markup', { name: props.item.name });
  return (
    <Dialog
      open={Boolean(source)}
      onOpenChange={(open) => {
        setSource(open ? props.source : undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size={props.stage ? 'sm' : 'icon'} aria-label={label} title={label}>
          <FilePenLineIcon aria-hidden="true" />
          {props.stage && (
            <span className="line-clamp-1">
              {props.item.name} · {props.item.key ?? t('all_keys')}
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent
        data-private=""
        aria-describedby={undefined}
        className="h-dvh max-h-dvh grid-rows-[auto_auto_minmax(10rem,1fr)_auto] gap-2 rounded-none p-3 sm:max-w-4xl print:hidden"
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate">{props.item.name}</DialogTitle>
            <p className="text-caption">{t('note_privacy')}</p>
          </div>
          <DialogClose asChild>
            <Button size="icon" variant="outline" aria-label={t('close')}>
              <XIcon aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        {source && <PdfReader {...props} source={source} annotations={layer.items} />}
      </DialogContent>
    </Dialog>
  );
}
