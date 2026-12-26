import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Label } from '@sundae/design-system/components/label';
import { Surface } from '@sundae/design-system/components/surface';
import { Switch } from '@sundae/design-system/components/switch';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MonitorPlayIcon,
  Settings2Icon,
  XIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { shapesFor, transposeChart } from '../../Chart';
import type { Key } from '../../Chart';
import type { PreferenceEdit, Preferences, Song, SongFiles } from '../../contracts';
import { SectionMarker, useChartSections } from './Chart';
import { PersonalControls } from './PersonalControls';
import { Practice } from './Practice';
import { PrivateChart } from './PrivateChart';
import { SaveError } from './SaveError';
import { StagePdfs } from './SongAttachments';
import { keepScreenAwake } from './WakeLock';

export type StageItem = { id: string; song: Song; key: Key; sequence?: readonly number[] };

type StageProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: StageItem[];
  selected: string;
  performanceKey: Key;
  preferences: Preferences;
  onPreferences: (edit: PreferenceEdit) => void;
  inCollection: boolean;
  collectionId?: string;
  files?: SongFiles;
  download?: Map<string, Blob>;
  onSelect: (id: string) => void;
};

type Position = { id: string; occurrence?: number };

function revealSection(button: HTMLButtonElement | null) {
  button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function SectionPicker(props: {
  sections: ReturnType<typeof useChartSections>;
  occurrence?: number;
  onChange: (occurrence?: number) => void;
}) {
  const t = useTranslations('Songs');
  return (
    <div className="flex items-center gap-1 overflow-x-auto py-1 *:shrink-0 *:-outline-offset-2">
      <Button
        ref={props.occurrence === undefined ? revealSection : undefined}
        className="min-h-11"
        variant={props.occurrence === undefined ? 'default' : 'ghost'}
        aria-pressed={props.occurrence === undefined}
        onClick={() => {
          props.onChange();
        }}
      >
        {t('all_sections')}
      </Button>
      {props.sections.map((part, occurrence) => (
        <Button
          ref={props.occurrence === occurrence ? revealSection : undefined}
          className="min-h-11 max-w-full"
          key={occurrence}
          aria-description={t('section', { number: occurrence + 1 })}
          variant={props.occurrence === occurrence ? 'default' : 'ghost'}
          aria-pressed={props.occurrence === occurrence}
          onClick={() => {
            props.onChange(occurrence);
          }}
        >
          <span data-numeric aria-hidden="true" className="text-caption">
            {occurrence + 1}
          </span>
          {part.color && <SectionMarker title={part.title} color={part.color} />}
          <span className="truncate">
            {part.title || t('section', { number: part.position + 1 })}
          </span>
        </Button>
      ))}
    </div>
  );
}

function isShortcut(event: React.KeyboardEvent) {
  return (
    event.target instanceof Node &&
    event.currentTarget.contains(event.target) &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !(event.target instanceof HTMLSelectElement) &&
    !(event.target instanceof HTMLInputElement) &&
    !event.defaultPrevented
  );
}

function StageSettings(
  props: Pick<StageProps, 'preferences' | 'onPreferences'> & {
    visible: boolean;
    id: string;
    itemId: string;
  },
) {
  const t = useTranslations('Songs');
  const [awake, setAwake] = useState(false);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    if (awake) {
      void keepScreenAwake({
        request: async () => await navigator.wakeLock.request('screen'),
        signal: controller.signal,
        onLost() {
          setAwake(false);
          setLost(true);
        },
      });
    }
    return () => {
      controller.abort();
    };
  }, [awake]);

  return (
    <>
      <div id={props.id} hidden={!props.visible} className="border-y border-border py-2">
        <PersonalControls
          id={props.itemId}
          preferences={props.preferences}
          onPreferences={props.onPreferences}
        >
          {navigator.wakeLock && (
            <Label>
              <Switch
                checked={awake}
                onCheckedChange={(checked) => {
                  setLost(false);
                  setAwake(checked);
                }}
              />
              {t('keep_awake')}
            </Label>
          )}
        </PersonalControls>
      </div>
      {lost && <output className="text-body-sm text-warning">{t('wake_lost')}</output>}
    </>
  );
}

function StageChart(
  props: StageProps & {
    position: Position;
    onMove: (position: Position) => void;
  },
) {
  const t = useTranslations('Songs');
  const [settings, setSettings] = useState(false);
  const settingsId = useId();
  const chart = useRef<HTMLElement>(null);
  const index = props.items.findIndex((item) => item.id === props.position.id);
  const item = props.items[index];
  const sections = useChartSections(item?.song.chart ?? '', item?.sequence);
  if (!item) {
    return null;
  }
  const { song, id } = item;
  const { occurrence } = props.position;
  const keyFor = (entry: StageProps['items'][number]) =>
    entry.id === props.selected ? props.performanceKey : entry.key;
  const key = keyFor(item);
  const capo = props.preferences.capos[id] ?? 0;
  const shapes = shapesFor(key, capo);
  const next = props.items[index + 1];
  const pin = props.collectionId ? { collectionId: props.collectionId, entryId: id } : undefined;

  function jump(position: Position) {
    chart.current?.scrollTo(0, 0);
    props.onMove(position);
  }
  function changeSong(offset: number) {
    const target = props.items[index + offset];
    if (props.inCollection && target) {
      jump({ id: target.id });
    }
  }
  function navigate(event: React.KeyboardEvent) {
    if (!isShortcut(event)) {
      return;
    }
    const { key: pressed } = event;
    if (props.inCollection && (pressed === 'ArrowLeft' || pressed === 'ArrowRight')) {
      event.preventDefault();
      changeSong(pressed === 'ArrowLeft' ? -1 : 1);
    }
    if (sections.length > 1 && (pressed === 'ArrowUp' || pressed === 'ArrowDown')) {
      event.preventDefault();
      const target = (occurrence ?? -1) + (pressed === 'ArrowUp' ? -1 : 1);
      if (target >= -1 && target < sections.length) {
        jump({ id, occurrence: target < 0 ? undefined : target });
      }
    }
    if (chart.current && (pressed === 'PageDown' || pressed === 'PageUp')) {
      event.preventDefault();
      chart.current.scrollBy(0, chart.current.clientHeight * (pressed === 'PageUp' ? -0.9 : 0.9));
    }
  }

  return (
    <DialogContent
      data-private=""
      aria-describedby={undefined}
      className="h-dvh max-h-dvh grid-rows-[auto_minmax(8rem,1fr)_auto] gap-3 rounded-none border-none bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none sm:rounded-none sm:px-[max(2rem,calc(50vw-32rem))] sm:py-6"
      onKeyDown={navigate}
      onCloseAutoFocus={(event) => {
        // Changing songs remounts the detail view and replaces the original trigger.
        if (id !== props.selected) {
          event.preventDefault();
          document.querySelector<HTMLButtonElement>(`#stage-${CSS.escape(id)}`)?.focus();
        }
      }}
    >
      <div className="@container grid min-w-0 gap-2">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1" aria-live="polite" aria-atomic="true">
            <DialogTitle className="text-heading-2">{song.title || t('untitled')}</DialogTitle>
            <p className="text-body-sm">
              {t('arrangement_revision', { name: song.arrangement, revision: song.revision })}
            </p>
            <p className="text-label text-primary">{t('part', { shapes, capo, key })}</p>
            {key !== item.key && <p className="text-caption">{t('personal_hint')}</p>}
            {occurrence !== undefined && (
              <span className="sr-only">
                {t('section', { number: occurrence + 1 })} {sections[occurrence]?.title}
              </span>
            )}
          </div>
          <Button
            size="icon"
            className="size-11"
            variant="ghost"
            aria-label={t('stage_settings')}
            title={t('stage_settings')}
            aria-expanded={settings}
            aria-controls={settingsId}
            onClick={() => {
              setSettings(!settings);
            }}
          >
            <Settings2Icon aria-hidden="true" />
          </Button>
          <DialogClose asChild>
            <Button size="icon" className="size-11" variant="outline" aria-label={t('close')}>
              <XIcon aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        <StageSettings
          visible={settings}
          id={settingsId}
          itemId={id}
          preferences={props.preferences}
          onPreferences={props.onPreferences}
        />
        <SaveError />
        {sections.length > 1 && (
          <SectionPicker
            sections={sections}
            occurrence={occurrence}
            onChange={(position) => {
              jump({ id, occurrence: position });
            }}
          />
        )}
        <Practice key={id} song={song} performanceKey={key} pin={pin} />
      </div>
      <section
        ref={chart}
        aria-label={t('chart')}
        aria-keyshortcuts="PageDown PageUp"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users focus and scroll long charts.
        tabIndex={0}
        className="@container min-w-0 overflow-y-auto overscroll-contain py-1"
      >
        <PrivateChart
          target={{ revisionId: song.revisionId, pin }}
          chart={transposeChart(song.chart, { from: song.key, to: shapes })}
          chords={props.preferences.chords}
          large={props.preferences.large}
          sequence={item.sequence}
          occurrence={occurrence}
        >
          <StagePdfs song={song} pin={pin} files={props.files} download={props.download} />
        </PrivateChart>
      </section>
      {props.inCollection && (
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <Button
            variant="outline"
            size="icon"
            className="size-12"
            aria-label={t('previous')}
            aria-keyshortcuts="ArrowLeft"
            disabled={!index}
            onClick={() => {
              changeSong(-1);
            }}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <div className="grid min-w-0 gap-1 text-center" aria-live="polite">
            <p className="text-label">
              {t('position', { current: index + 1, total: props.items.length })}
            </p>
            {next && (
              <p className="flex min-w-0 items-center justify-center gap-2 text-body-sm text-primary">
                <span className="line-clamp-2">{t('up_next', { title: next.song.title })}</span>
                <span className="shrink-0 rounded-xs bg-secondary px-2 py-1 text-label">
                  {keyFor(next)}
                </span>
              </p>
            )}
          </div>
          <Button
            variant="outline"
            size="icon"
            className="size-12"
            aria-label={t('next')}
            aria-keyshortcuts="ArrowRight"
            disabled={!next}
            onClick={() => {
              changeSong(1);
            }}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      )}
    </DialogContent>
  );
}

export function Stage(props: StageProps) {
  const t = useTranslations('Songs');
  const { open } = props;
  const [position, setPosition] = useState<Position>({ id: props.selected });
  const current = props.items.some((item) => item.id === position.id)
    ? position
    : { id: props.selected };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        props.onOpenChange(next);
        if (!next && current.id !== props.selected) {
          props.onSelect(current.id);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button id={`stage-${props.selected}`} variant="stage">
          <MonitorPlayIcon aria-hidden="true" />
          {t('stage')}
        </Button>
      </DialogTrigger>
      <Surface data-theme="stage" className="contents">
        {open && <StageChart {...props} position={current} onMove={setPosition} />}
      </Surface>
    </Dialog>
  );
}
