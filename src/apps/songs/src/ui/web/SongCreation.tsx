import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { cn } from '@sundae/design-system/lib/utils';
import { ArrowLeftIcon, CodeXmlIcon, EyeIcon, PencilIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslations } from 'use-intl';
import { chartMetadata, writeMetadata } from '../../ChartFile';
import { readStructure, writeStructure } from '../../ChartStructure';
import { setTags } from '../../Composition';
import { editSource, importChart, reverseChartEdit } from '../../Editing';
import type { Edit } from '../../Editing';
import { maxChartLength, maxDetailLength } from '../../Limits';
import { Chart, useSectionLabels } from './Chart';
import { ChartEditor, ChartWarnings, ImportChart } from './ChartEditor';
import { CreationDetails } from './CreationDetails';
import { SectionEditor } from './SectionEditor';
import { useEditingHold } from './SongsActivity';
import { StructureList } from './SongStructure';
import type { StructureProps } from './SongStructure';

type CreationProps = {
  heading: string;
  saveLabel: string;
  saving: boolean;
  stale: boolean;
  dialog: boolean;
  onExit: () => void;
  onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => void;
  edit: Edit;
  initial: Edit;
  editDetails?: boolean;
  onChange: (patch: Partial<Edit>) => void;
  children: React.ReactNode;
};

function CreationHeader(props: {
  heading: string;
  saving: boolean;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('Songs');
  return (
    <header className="flex min-h-15 shrink-0 flex-wrap items-center gap-2 border-b border-border py-1.5 text-heading">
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
        {props.children}
      </fieldset>
    </header>
  );
}

function TitleField(props: {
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
        required
        maxLength={maxDetailLength}
        value={props.title}
        placeholder={t('add_title')}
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

type Snapshot = { patch: Partial<Edit>; index: number };

function useComposition(props: CreationProps) {
  const t = useTranslations('Songs');
  const [selected, setSelected] = useState(0);
  const [tooLong, setTooLong] = useState(false);
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const structure = readStructure(props.edit.chart, { ...useSectionLabels(), first: t('verse') });
  const active = Math.min(selected, (structure?.sections.length ?? 1) - 1);
  const { chart } = props.edit;

  function snapshot(patch: Partial<Edit>): Snapshot {
    return { patch: reverseChartEdit(props.edit, patch), index: active };
  }

  function update(changes: Partial<Edit>, index = active) {
    const patch =
      changes.chart === undefined && chart.includes('{')
        ? { ...changes, chart: writeMetadata({ chart, song: changes, edited: true }).source }
        : changes;
    if (patch.chart !== undefined && patch.chart !== chart) {
      if (patch.chart.length > maxChartLength) {
        setTooLong(true);
        return;
      }
      setTooLong(false);
      setPast([...past.slice(-99), snapshot(patch)]);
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
    const current = snapshot(target.patch);
    setPast(undo ? past.slice(0, -1) : [...past, current]);
    setFuture(undo ? [...future, current] : future.slice(0, -1));
    setSelected(target.index);
    setTooLong(false);
    props.onChange(target.patch);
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

function SongPreview(props: { edit: Edit; hasText: boolean }) {
  const t = useTranslations('Songs');
  const { edit } = props;
  return (
    <>
      <h2 className="text-heading-1 text-heading">{edit.title || t('untitled')}</h2>
      <p className="mt-0.5 mb-4 text-body-sm text-subtle-foreground">
        {[edit.writer, edit.arrangement, edit.key, t('bpm', { tempo: edit.tempo }), edit.meter]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {props.hasText ? <Chart chart={edit.chart} chords library /> : <p>{t('preview_empty')}</p>}
    </>
  );
}

export function SongCreation(props: CreationProps) {
  const t = useTranslations('Songs');
  useEditingHold();
  const [preview, setPreview] = useState(false);
  const [source, setSource] = useState(props.dialog);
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
    setPreview(false);
  }

  const importer = <ImportChart lyrics={!props.dialog} hasText={hasText} onImport={load} />;
  const notices = (
    <div className="max-h-[45dvh] shrink-0 overflow-y-auto empty:hidden">
      {props.children}
      {tooLong && (
        <Alert variant="destructive">{t('chart_too_long', { max: maxChartLength })}</Alert>
      )}
    </div>
  );
  const actions = (
    <>
      <Button
        variant="outline"
        aria-pressed={preview}
        className="aria-pressed:bg-player"
        title={t('chart_preview')}
        onClick={() => {
          setPreview(!preview);
        }}
      >
        <EyeIcon aria-hidden="true" />
        <span className="@max-2xl/workspace:sr-only">{t('chart_preview')}</span>
      </Button>
      {props.dialog && (
        <Button variant="outline" onClick={props.onExit}>
          {t('cancel')}
        </Button>
      )}
      <Button type="submit" loading={props.saving} disabled={props.stale}>
        {props.saveLabel}
      </Button>
    </>
  );

  return (
    <form
      data-private=""
      data-unsaved={edit !== props.initial || undefined}
      aria-label={props.heading}
      className={cn(
        '@container/workspace flex min-w-0 flex-col wrap-anywhere',
        props.dialog ? 'h-[min(42rem,70dvh)] min-h-0' : 'md:h-full',
      )}
      onSubmit={props.onSubmit}
    >
      <div className="flex min-h-0 flex-1 flex-col @max-5xl/workspace:overflow-y-auto">
        {props.dialog ? (
          <fieldset disabled={props.saving} className="grid min-w-0 shrink-0 gap-2">
            {importer}
          </fieldset>
        ) : (
          <>
            <CreationHeader heading={props.heading} saving={props.saving} onBack={props.onExit}>
              {importer}
              <span
                className="mx-1 h-4 border-s border-border @max-2xl/workspace:hidden"
                aria-hidden="true"
              />
              {actions}
            </CreationHeader>
            {notices}
          </>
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
              <SongPreview edit={edit} hasText={hasText} />
            ) : (
              <>
                <TitleField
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
                      onUndo={undo}
                      onRedo={redo}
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
      {props.dialog && (
        <>
          {notices}
          <fieldset
            disabled={props.saving}
            className="flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border pt-3"
          >
            {actions}
          </fieldset>
        </>
      )}
    </form>
  );
}
