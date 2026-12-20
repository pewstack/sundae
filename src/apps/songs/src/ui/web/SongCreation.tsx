import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { cn } from '@sundae/design-system/lib/utils';
import { ArrowLeftIcon, CodeXmlIcon, EyeIcon, PencilIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslations } from 'use-intl';
import { chartMetadata, writeMetadata } from '../../ChartFile';
import { readStructure, writeStructure } from '../../ChartStructure';
import { setTags } from '../../Composition';
import { editSource, importChart } from '../../Editing';
import type { Edit } from '../../Editing';
import { maxChartLength, maxDetailLength } from '../../Limits';
import { Chart, useSectionLabels } from './Chart';
import { ChartEditor, ChartWarnings, ImportChart } from './ChartEditor';
import { CreationDetails } from './CreationDetails';
import { SectionEditor } from './SectionEditor';
import { StructureList } from './SongStructure';
import type { StructureProps } from './SongStructure';

type HeaderProps = {
  heading: string;
  saveLabel: string;
  saving: boolean;
  stale: boolean;
  onBack: () => void;
};

type CreationProps = HeaderProps & {
  edit: Edit;
  initial: Edit;
  draft: boolean;
  editDetails?: boolean;
  onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => void;
  onChange: (patch: Partial<Edit>) => void;
  children: React.ReactNode;
};

function CreationHeader(
  props: HeaderProps & {
    preview: boolean;
    hasText: boolean;
    onImport: (value: string) => void;
    onPreview: () => void;
  },
) {
  const t = useTranslations('Songs');
  return (
    <header className="flex min-h-15 shrink-0 flex-wrap items-center gap-2 border-b border-border py-1.5 text-heading @5xl/workspace:pe-4">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('back')}
        title={t('back')}
        onClick={props.onBack}
        disabled={props.saving}
      >
        <ArrowLeftIcon aria-hidden="true" />
      </Button>
      <h1 className="me-auto text-heading-2">{props.heading}</h1>
      <fieldset
        disabled={props.saving}
        className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2 @max-sm/workspace:[&_button]:px-2"
      >
        <ImportChart lyrics hasText={props.hasText} onImport={props.onImport} />
        <span
          className="mx-1 h-4 border-s border-border @max-2xl/workspace:hidden"
          aria-hidden="true"
        />
        <Button
          variant="outline"
          aria-pressed={props.preview}
          className="aria-pressed:bg-player"
          title={t('chart_preview')}
          onClick={props.onPreview}
        >
          <EyeIcon aria-hidden="true" />
          <span className="@max-2xl/workspace:sr-only">{t('chart_preview')}</span>
        </Button>
        <Button type="submit" loading={props.saving} disabled={props.stale}>
          {props.saveLabel}
        </Button>
      </fieldset>
    </header>
  );
}

function TitleField(props: {
  draft: boolean;
  title: string;
  source: boolean;
  sourceOnly: boolean;
  onTitle: (value: string) => void;
  onToggle: () => void;
}) {
  const t = useTranslations('Songs');
  const id = useId();
  return (
    <div className="mb-4 flex items-center gap-2 text-heading">
      <label htmlFor={id} className="cursor-text ps-1">
        <PencilIcon aria-hidden="true" className="size-4" />
        <span className="sr-only">{t('title')}</span>
      </label>
      <input
        id={id}
        className="min-w-0 flex-1 bg-transparent text-heading-1 placeholder:text-muted-foreground/65"
        required={!props.draft}
        maxLength={maxDetailLength}
        value={props.title}
        placeholder={t(props.draft ? 'untitled' : 'add_title')}
        onChange={(event) => {
          props.onTitle(event.target.value);
        }}
      />
      <Button
        variant="ghost"
        title={t('source_mode')}
        aria-label={t('source_mode')}
        aria-pressed={props.source}
        disabled={props.sourceOnly}
        className="text-muted-foreground aria-pressed:bg-accent"
        onClick={props.onToggle}
      >
        <CodeXmlIcon aria-hidden="true" />
        <span className="@max-sm/score:hidden">{t('chordpro')}</span>
      </Button>
    </div>
  );
}

type Snapshot = { chart: string; index: number };

function useComposition(props: CreationProps) {
  const t = useTranslations('Songs');
  const [selected, setSelected] = useState(0);
  const [tooLong, setTooLong] = useState(false);
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const structure = readStructure(props.edit.chart, { ...useSectionLabels(), first: t('verse') });
  const active = Math.min(selected, (structure?.sections.length ?? 1) - 1);
  const current = { chart: props.edit.chart, index: active };

  function update(changes: Partial<Edit>, index = active) {
    const patch =
      changes.chart === undefined && current.chart.includes('{')
        ? { ...changes, chart: writeMetadata(current.chart, changes).source }
        : changes;
    if (patch.chart !== undefined && patch.chart !== current.chart) {
      if (patch.chart.length > maxChartLength) {
        setTooLong(true);
        return;
      }
      setTooLong(false);
      setPast([...past.slice(-99), current]);
      setFuture([]);
      setSelected(index);
    }
    props.onChange(patch);
  }

  function restore(direction: 'undo' | 'redo') {
    const undo = direction === 'undo';
    const target = (undo ? past : future).at(-1);
    if (!target) {
      return;
    }
    setPast(undo ? past.slice(0, -1) : [...past, current]);
    setFuture(undo ? [...future, current] : future.slice(0, -1));
    setSelected(target.index);
    setTooLong(false);
    props.onChange(editSource(props.edit, target.chart));
  }

  const outline: StructureProps | undefined = structure && {
    sections: structure.sections,
    active,
    onSelect: setSelected,
    onChange: (sections, index) => {
      update({ chart: writeStructure({ ...structure, sections }) }, index);
    },
  };
  return {
    outline,
    update,
    tooLong,
    undo: past.length
      ? () => {
          restore('undo');
        }
      : undefined,
    redo: future.length
      ? () => {
          restore('redo');
        }
      : undefined,
  };
}

export function SongCreation(props: CreationProps) {
  const t = useTranslations('Songs');
  const [preview, setPreview] = useState(false);
  const [source, setSource] = useState(false);
  const { edit } = props;
  const { outline, update, tooLong, undo, redo } = useComposition(props);
  const raw = source || !outline;
  const hasText = Boolean(edit.chart.replaceAll(/^\{(?:tags|keywords):.*\}$/gmu, '').trim());
  function load(chart: string) {
    const base =
      !props.initial.version && edit.language === props.initial.language
        ? { ...edit, language: '' }
        : edit;
    const next = importChart(base, chart);
    const { tags } = chartMetadata(edit.chart);
    if (!hasText && tags.length) {
      next.chart = setTags(chart, [...new Set([...tags, ...chartMetadata(chart).tags])]);
    }
    update({ ...next, language: next.language || edit.language }, 0);
    setSource(false);
    setPreview(false);
  }

  return (
    <form
      data-private=""
      data-unsaved={edit !== props.initial || undefined}
      data-song-editor=""
      aria-label={props.heading}
      className="@container/workspace flex flex-col wrap-anywhere md:h-full"
      onSubmit={props.onSubmit}
    >
      <div className="flex min-h-0 flex-1 flex-col @max-5xl/workspace:overflow-y-auto @5xl/workspace:-me-4">
        <CreationHeader
          heading={props.heading}
          saveLabel={props.saveLabel}
          stale={props.stale}
          hasText={hasText}
          preview={preview}
          saving={props.saving}
          onBack={props.onBack}
          onImport={load}
          onPreview={() => {
            setPreview(!preview);
          }}
        />
        <div className="max-h-[45dvh] shrink-0 overflow-y-auto empty:hidden">
          {props.draft && (
            <p className="py-2 text-caption text-subtle-foreground">{t('private_hint')}</p>
          )}
          {props.children}
        </div>
        {tooLong && (
          <Alert variant="destructive">{t('chart_too_long', { max: maxChartLength })}</Alert>
        )}
        <fieldset
          disabled={props.saving}
          className={cn(
            'grid min-h-0 min-w-0 flex-1 content-start @5xl/workspace:grid-rows-[minmax(0,1fr)] @5xl/workspace:content-stretch',
            raw || preview
              ? '@5xl/workspace:grid-cols-[minmax(0,1fr)_clamp(16rem,22%,19rem)]'
              : '@5xl/workspace:grid-cols-[clamp(10rem,16%,13rem)_minmax(0,1fr)_clamp(16rem,22%,19rem)]',
          )}
        >
          {!raw && !preview && outline && <StructureList {...outline} />}
          <div className="@container/score min-w-0 pt-4 pb-5 @5xl/workspace:overflow-y-auto @5xl/workspace:px-5 @6xl/workspace:px-6">
            {preview ? (
              <>
                <h2 className="text-heading-1 text-heading">{edit.title || t('untitled')}</h2>
                <p className="mt-0.5 mb-4 text-body-sm text-subtle-foreground">
                  {[
                    edit.writer,
                    edit.arrangement,
                    edit.key,
                    t('bpm', { tempo: edit.tempo }),
                    edit.meter,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {hasText ? (
                  <Chart chart={edit.chart} chords library />
                ) : (
                  <p>{t('preview_empty')}</p>
                )}
              </>
            ) : (
              <>
                <TitleField
                  draft={props.draft}
                  title={edit.title}
                  source={raw}
                  sourceOnly={!outline}
                  onTitle={(title) => {
                    update({ title });
                  }}
                  onToggle={() => {
                    setSource(!raw);
                  }}
                />
                {raw || !outline ? (
                  <>
                    {!outline && <Alert className="mb-3">{t('source_only')}</Alert>}
                    <ChartEditor
                      value={edit.chart}
                      onChange={(chart) => {
                        setSource(true);
                        update(editSource(edit, chart));
                      }}
                      onImport={load}
                    />
                  </>
                ) : (
                  <>
                    <ChartWarnings chart={edit.chart} />
                    <SectionEditor
                      key={outline.active}
                      {...outline}
                      onUndo={undo}
                      onRedo={redo}
                      songKey={edit.key}
                      onImport={hasText ? undefined : load}
                    />
                  </>
                )}
              </>
            )}
          </div>
          <CreationDetails edit={edit} editDetails={props.editDetails} onChange={update} />
        </fieldset>
      </div>
    </form>
  );
}
