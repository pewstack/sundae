import { Alert } from '@sundae/ui-web/components/alert';
import { Button } from '@sundae/ui-web/components/button';
import { Checkbox } from '@sundae/ui-web/components/checkbox';
import { Field } from '@sundae/ui-web/components/field';
import { Label } from '@sundae/ui-web/components/label';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import { DownloadIcon, PrinterIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Chart } from './Chart';
import { plainLyrics, sectionsOf, shift } from './Model';
import type { Part, View } from './Model';
import { Credits, usePartSelection, SelectionHeader, shareable } from './SharingParts';
import type { MusicSelection } from './SharingParts';

const views = ['both', 'lyrics', 'chords'] as const;

function KeyLine(props: { part: Part }) {
  const t = useTranslations('SongsAccess');
  const { concert, capo } = props.part;
  return capo
    ? t('capo', { capo, key: concert, shapes: shift(concert, -capo) })
    : t('key', { key: concert });
}

function Paper(props: { paper: string; children: React.ReactNode }) {
  const size =
    props.paper === 'a4'
      ? 'aspect-210/297 max-w-[595px] print:[page:songs-a4]'
      : 'aspect-17/22 max-w-[612px] print:[page:songs-letter]';
  return (
    <article
      className={`mx-auto min-h-min w-full bg-white p-4 text-black shadow-raised [--primary:var(--color-black)] [--subtle-foreground:var(--color-black)] sm:p-8 print:aspect-auto print:max-w-none print:break-after-page print:p-0 print:shadow-none print:last:break-after-auto ${size}`}
    >
      {props.children}
    </article>
  );
}

function ChartSheet(props: { part: Part; view: View; size: number }) {
  const t = useTranslations('SongsAccess');
  const formatter = useFormatter();
  const { song, arrangement, concert, capo } = props.part;
  const revision = arrangement.revisions.at(-1);
  return (
    <>
      <header className="mb-5 grid break-inside-avoid break-after-avoid gap-1 border-b border-black/15 pb-4">
        <h2 className="text-heading-2">{song.title}</h2>
        <p className="text-heading-4">
          {arrangement.name} · <KeyLine part={props.part} />
        </p>
        <p className="text-caption">
          {t('tempo', { tempo: arrangement.tempo, meter: arrangement.meter })} ·{' '}
          {revision
            ? t('revision', {
                version: revision.version,
                date: formatter.dateTime(new Date(revision.date), { dateStyle: 'medium' }),
              })
            : t('draft')}
        </p>
        <Credits song={song} />
      </header>
      {props.part.cue && <p className="mb-3 text-label italic">{props.part.cue}</p>}
      <Chart
        source={arrangement.source}
        from={arrangement.key}
        to={shift(concert, -capo)}
        size={props.size}
        view={props.view}
      />
    </>
  );
}

function SourceExport(props: { part: Part; text: boolean }) {
  const t = useTranslations('SongsAccess');
  const { song, arrangement } = props.part;
  const content = props.text ? plainLyrics(arrangement.source) : arrangement.source;
  return (
    <div className="grid gap-4">
      <Alert variant={props.text ? 'warning' : 'info'}>
        {props.text ? t('text_warning') : t('original_key', { key: arrangement.key })}
      </Alert>
      <pre className="rounded-md border border-border bg-card p-4 text-mono-md whitespace-pre-wrap">
        {content}
      </pre>
      <Button asChild className="justify-self-end">
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(content)}`}
          download={`${song.title} - ${arrangement.name}.${props.text ? 'txt' : 'cho'}`}
        >
          <DownloadIcon aria-hidden="true" />
          {t('download_chart')}
        </a>
      </Button>
    </div>
  );
}

function hasChart(part: Part) {
  return part.song.rights !== 'unverified' && !!part.arrangement.source.trim();
}

function mayOverflow(props: { part: Part; view: View; size: number; paper: string }) {
  const sections = sectionsOf(props.part.arrangement.source);
  const height = props.paper === 'a4' ? 850 : 780;
  const lines = sections.reduce((total, section) => total + section.lines.length, 0);
  return sections.length * 52 + lines * props.size * (props.view === 'both' ? 2.8 : 1.8) > height;
}

function PrintPreview(props: {
  paper: string;
  size: number;
  view: View;
  order: boolean;
  parts: ReturnType<typeof usePartSelection>;
  selected: ReturnType<typeof usePartSelection>;
  setName?: string;
  canPrint: boolean;
}) {
  const t = useTranslations('SongsAccess');
  const skipped = props.selected.flatMap((part) =>
    part.song.files
      .filter(
        (file) =>
          file.kind === 'pdf' &&
          (!file.arrangementId || file.arrangementId === part.arrangement.id),
      )
      .map((file) => [file.name, file.key].filter(Boolean).join(' · ')),
  );
  const overflow = props.selected.some((part) =>
    mayOverflow({ part, view: props.view, size: props.size, paper: props.paper }),
  );
  return (
    <>
      <div className="grid gap-3 print:hidden">
        {!props.order && skipped.length > 0 && (
          <p className="text-caption text-subtle-foreground">
            {t('skip_files', { files: skipped.join(', ') })}
          </p>
        )}
        {!props.order && overflow && <Alert variant="warning">{t('overflow')}</Alert>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-label">
            {props.order ? t('order') : t('chart_count', { count: props.selected.length })}
          </span>
          <Button
            onClick={() => {
              window.print();
            }}
            disabled={!props.canPrint}
          >
            <PrinterIcon aria-hidden="true" />
            {t('print_pdf')}
          </Button>
        </div>
      </div>
      {props.canPrint && (
        <div className="space-y-5 rounded-lg bg-muted p-2 sm:p-5 print:space-y-0 print:bg-white print:p-0">
          <style media="print">
            {
              '@page songs-a4 { size: A4; margin: 14mm; } @page songs-letter { size: letter; margin: 14mm; }'
            }
          </style>
          {props.order ? (
            <Paper paper={props.paper}>
              <h2 className="mb-4 text-heading-2">{props.setName}</h2>
              <ol className="divide-y divide-black/15">
                {props.parts.map((entry) => (
                  <li key={entry.number} className="grid break-inside-avoid gap-1 py-3">
                    <span className="text-heading-3">
                      {entry.number}. {entry.song.title}
                    </span>
                    <span className="text-label">
                      {entry.arrangement.name} · <KeyLine part={entry} />
                    </span>
                  </li>
                ))}
              </ol>
            </Paper>
          ) : (
            props.selected.map((part) => (
              <Paper key={part.number} paper={props.paper}>
                <ChartSheet part={part} view={props.view} size={props.size} />
              </Paper>
            ))
          )}
        </div>
      )}
    </>
  );
}

export function Print(props: MusicSelection & { view?: View; size?: number }) {
  const t = useTranslations('SongsAccess');
  const [paper, setPaper] = useState('a4');
  const [format, setFormat] = useState('pdf');
  const [view, setView] = useState(props.view ?? 'both');
  const [size, setSize] = useState(props.size ?? 17);
  const order = format === 'order';
  const parts = usePartSelection(props.parts);
  const [first] = parts;
  const selected = parts.filter((part) => hasChart(part) && part.included);
  const sourcePart = selected.find((part) => shareable(part.song));
  const canPrint = order ? parts.length > 0 : selected.length > 0;
  const printing = order || format === 'pdf';

  return (
    <div className="grid grid-cols-1 gap-5 wrap-anywhere print:block">
      <SelectionHeader {...props} title={t('print_export')} />
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 print:hidden">
        <Field label={t('format')}>
          <NativeSelect
            value={format}
            onChange={(event) => {
              setFormat(event.target.value);
            }}
          >
            <option value="pdf">{t(props.setName ? 'packet' : 'pdf')}</option>
            {props.setName ? (
              <option value="order">{t('order')}</option>
            ) : (
              <>
                <option value="chordpro" disabled={!sourcePart}>
                  {t('chordpro')}
                </option>
                <option value="text" disabled={!sourcePart}>
                  {t('text')}
                </option>
              </>
            )}
          </NativeSelect>
        </Field>
        {printing && (
          <Field label={t('paper')}>
            <NativeSelect
              value={paper}
              onChange={(event) => {
                setPaper(event.target.value);
              }}
            >
              <option value="a4">{t('a4')}</option>
              <option value="letter">{t('letter')}</option>
            </NativeSelect>
          </Field>
        )}
        {format === 'pdf' && (
          <>
            <Field label={t('part')}>
              <NativeSelect
                value={view}
                onChange={(event) => {
                  setView(views.find((item) => item === event.target.value) ?? 'both');
                }}
              >
                {views.map((item) => (
                  <option key={item} value={item}>
                    {t(item)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t('size')}>
              <NativeSelect
                value={size}
                onChange={(event) => {
                  setSize(Number(event.target.value));
                }}
              >
                {[...new Set([14, 17, 19, 22, 26, 30, props.size ?? 17])]
                  .toSorted((a, b) => a - b)
                  .map((value) => (
                    <option value={value} key={value}>
                      {t('pixels', { value })}
                    </option>
                  ))}
              </NativeSelect>
            </Field>
          </>
        )}
      </div>
      {props.setName && format === 'pdf' && (
        <fieldset className="grid divide-y divide-border print:hidden">
          <legend className="mb-2 text-label">{t('confirm')}</legend>
          {parts.map((part) => (
            <Label key={part.number} className="flex-wrap gap-x-3 gap-y-1 py-2">
              <Checkbox
                checked={hasChart(part) && part.included}
                disabled={!hasChart(part)}
                onCheckedChange={part.handleInclude}
              />
              <span>
                {part.number}. {part.song.title} · {part.arrangement.name}
              </span>
              <span className="ms-auto text-caption text-subtle-foreground">
                {hasChart(part) ? <KeyLine part={part} /> : t('skipped')}
              </span>
            </Label>
          ))}
        </fieldset>
      )}
      {!props.setName && first && !sourcePart && (
        <div className="grid gap-2 print:hidden">
          <Alert variant="warning">{t(canPrint ? 'team_print' : 'no_export')}</Alert>
          <Credits song={first.song} />
        </div>
      )}
      {printing ? (
        <PrintPreview
          order={order}
          size={size}
          paper={paper}
          view={view}
          parts={parts}
          selected={selected}
          setName={props.setName}
          canPrint={canPrint}
        />
      ) : (
        sourcePart && <SourceExport part={sourcePart} text={format === 'text'} />
      )}
    </div>
  );
}
