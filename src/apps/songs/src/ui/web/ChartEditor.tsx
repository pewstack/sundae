import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { Textarea } from '@sundae/design-system/components/textarea';
import { CloudDownloadIcon, FileUpIcon, PlusIcon, Redo2Icon, Undo2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { isChord } from '../../Chart';
import { chartMetadata, unknownChords } from '../../ChartFile';
import { maxChartLength } from '../../Limits';
import { Chart } from './Chart';

export function ImportChart(props: {
  lyrics?: boolean;
  hasText: boolean;
  onImport: (value: string) => void;
}) {
  const t = useTranslations('Songs');
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState('');
  async function load(file: File) {
    setPending(undefined);
    setError('');
    if (file.size > 4 * maxChartLength) {
      setError(t('chart_too_long', { max: maxChartLength }));
      return;
    }
    try {
      const chart = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (!chart.trim() || chart.includes('\0')) {
        setError(t('import_error'));
      } else if (chart.length > maxChartLength) {
        setError(t('chart_too_long', { max: maxChartLength }));
      } else if (props.hasText) {
        setPending(chart);
      } else {
        props.onImport(chart);
      }
    } catch {
      setError(t('import_error'));
    }
  }

  return (
    <>
      <input
        aria-label={t('import_chordpro')}
        type="file"
        hidden
        ref={input}
        accept=".cho,.chordpro,.chord,.crd,.chopro,.pro,.txt,text/plain"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            void load(file);
          }
        }}
      />
      <Button
        variant="outline"
        className="w-fit"
        title={props.lyrics ? t('import_lyrics') : undefined}
        onClick={() => input.current?.click()}
      >
        {props.lyrics ? (
          <CloudDownloadIcon aria-hidden="true" className="text-primary" />
        ) : (
          <FileUpIcon aria-hidden="true" />
        )}
        <span className={props.lyrics ? '@max-2xl/workspace:sr-only' : undefined}>
          {t(props.lyrics ? 'import_lyrics' : 'import_chordpro')}
        </span>
      </Button>
      {error && <Alert variant="destructive">{error}</Alert>}
      {pending && (
        <Alert variant="warning">
          {t('replace_warning')}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setPending(undefined);
              }}
            >
              {t('cancel')}
            </Button>
            <Button
              onClick={() => {
                props.onImport(pending);
                setPending(undefined);
              }}
            >
              {t('replace_chart')}
            </Button>
          </div>
        </Alert>
      )}
    </>
  );
}

export function ChartWarnings(props: { chart: string }) {
  const t = useTranslations('Songs');
  const { unsupportedKey, capo } = chartMetadata(props.chart);
  const unknown = unknownChords(props.chart);
  return (
    <>
      {unsupportedKey && (
        <Alert variant="warning">{t('unsupported_key', { key: unsupportedKey })}</Alert>
      )}
      {capo && capo !== '0' && <Alert variant="warning">{t('capo_directive', { capo })}</Alert>}
      {unknown.length > 0 && (
        <Alert variant="warning">{t('unknown_symbols', { symbols: unknown.join(', ') })}</Alert>
      )}
    </>
  );
}

export function HistoryButtons(props: { onUndo?: () => void; onRedo?: () => void }) {
  const t = useTranslations('Songs');
  return (
    <div className="ms-auto flex gap-1 border-s border-border ps-2 [&_button:disabled]:bg-transparent">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('undo')}
        title={t('undo')}
        disabled={!props.onUndo}
        onClick={props.onUndo}
      >
        <Undo2Icon aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('redo')}
        title={t('redo')}
        disabled={!props.onRedo}
        onClick={props.onRedo}
      >
        <Redo2Icon aria-hidden="true" />
      </Button>
    </div>
  );
}

export function ChartEditor(props: {
  value: string;
  onChange: (value: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onImport: (value: string) => void;
}) {
  const t = useTranslations('Songs');
  const field = useRef<HTMLTextAreaElement>(null);
  const [symbol, setSymbol] = useState('G');
  const [tooLong, setTooLong] = useState(false);
  function insert() {
    const input = field.current;
    if (input) {
      input.setRangeText(`[${symbol.trim()}]`, input.selectionStart, input.selectionStart, 'end');
      props.onChange(input.value);
      input.focus();
    }
  }

  return (
    <div className="grid min-w-0 content-start gap-3 md:grid-cols-2 md:gap-x-5">
      <div className="grid min-w-0 content-start gap-3">
        <Field
          label={t('chart')}
          description={t('chart_hint')}
          error={tooLong ? t('chart_too_long', { max: maxChartLength }) : undefined}
        >
          <Textarea
            ref={field}
            rows={7}
            maxLength={maxChartLength}
            value={props.value}
            onKeyDown={(event) => {
              if (
                !event.nativeEvent.isComposing &&
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === 'z'
              ) {
                event.preventDefault();
                const restore = event.shiftKey ? props.onRedo : props.onUndo;
                restore?.();
              }
            }}
            onPaste={(event) => {
              const input = event.currentTarget;
              const pasted = event.clipboardData.getData('text/plain');
              if (
                pasted.length + input.value.length - (input.selectionEnd - input.selectionStart) >
                maxChartLength
              ) {
                event.preventDefault();
                setTooLong(true);
              } else if (
                pasted &&
                input.selectionEnd - input.selectionStart === input.value.length
              ) {
                event.preventDefault();
                setTooLong(false);
                props.onImport(pasted);
              }
            }}
            onChange={(event) => {
              setTooLong(false);
              props.onChange(event.target.value);
            }}
            placeholder={t('chart_example')}
            required
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <Label>
            {t('chord')}
            <Input
              className="w-24"
              value={symbol}
              maxLength={48}
              onChange={(event) => {
                setSymbol(event.target.value);
              }}
            />
          </Label>
          <Button
            variant="outline"
            disabled={
              !isChord(symbol.trim()) ||
              props.value.length + symbol.trim().length + 2 > maxChartLength
            }
            onClick={insert}
          >
            <PlusIcon aria-hidden="true" />
            {t('insert_chord')}
          </Button>
          <HistoryButtons onUndo={props.onUndo} onRedo={props.onRedo} />
        </div>
      </div>
      <div className="@container grid max-h-96 min-w-0 content-start gap-3 overflow-y-auto rounded-md bg-muted p-4">
        <h3 className="text-heading-4">{t('chart_preview')}</h3>
        <ChartWarnings chart={props.value} />
        {props.value ? (
          <Chart chart={props.value} chords />
        ) : (
          <p className="text-body-sm text-subtle-foreground">{t('preview_empty')}</p>
        )}
      </div>
    </div>
  );
}
