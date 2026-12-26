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
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Key } from '../../Chart';
import type { PreferenceEdit, Preferences, Song } from '../../contracts';
import { PerformanceChart, SectionMarker, useChartSections } from './Chart';
import { PerformancePart, PersonalControls } from './PersonalControls';
import { SaveError } from './SaveError';
import { keepScreenAwake } from './WakeLock';

type StageItem = {
  sequence?: number[];
  id: string;
  context?: React.ReactNode;
  cue?: string;
} & ({ song: Song; key: Key; title?: never } | { title: string; song?: never; key?: never });

type StageProps = {
  items: StageItem[];
  selected: string;
  performanceKey?: Key;
  navigation?: {
    previous: string;
    next: string;
    position: (current: number, total: number) => string;
  };
  preferences: Preferences;
  onPreferences: (edit: PreferenceEdit) => void;
  inCollection: boolean;
  onSelect: (id: string) => void;
};

type Position = { id: string; section?: number };

function revealSection(button: HTMLButtonElement | null) {
  button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function SectionPicker(props: {
  sections: ReturnType<typeof useChartSections>;
  section?: number;
  onChange: (section?: number) => void;
}) {
  const t = useTranslations('Songs');
  return (
    <div className="flex items-center gap-1 overflow-x-auto py-1 *:shrink-0 *:-outline-offset-2">
      <Button
        ref={props.section === undefined ? revealSection : undefined}
        className="min-h-11"
        variant={props.section === undefined ? 'default' : 'ghost'}
        aria-pressed={props.section === undefined}
        onClick={() => {
          props.onChange();
        }}
      >
        {t('all_sections')}
      </Button>
      {props.sections.map((part) => (
        <Button
          ref={props.section === part.position ? revealSection : undefined}
          className="min-h-11 max-w-full"
          key={part.position}
          aria-description={t('section', { number: part.position + 1 })}
          variant={props.section === part.position ? 'default' : 'ghost'}
          aria-pressed={props.section === part.position}
          onClick={() => {
            props.onChange(part.position);
          }}
        >
          <span data-numeric aria-hidden="true" className="text-caption">
            {part.position + 1}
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
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !(event.target instanceof HTMLSelectElement) &&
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

function StageHeading(props: {
  item: StageItem;
  performanceKey?: Key;
  capo: number;
  section?: number;
  sections: ReturnType<typeof useChartSections>;
}) {
  const t = useTranslations('Songs');
  const { item, performanceKey: key, capo, section, sections } = props;
  const { song } = item;
  return (
    <div className="min-w-0 flex-1" aria-live="polite" aria-atomic="true">
      <DialogTitle className="text-heading-2 wrap-anywhere">
        {song ? song.title || t('untitled') : item.title}
      </DialogTitle>
      {song && key && (
        <>
          <p className="text-body-sm wrap-anywhere">
            {t('arrangement_revision', { name: song.arrangement, revision: song.revision })}
          </p>
          <PerformancePart performanceKey={key} capo={capo} />
          {key !== item.key && <p className="text-caption">{t('personal_hint')}</p>}
        </>
      )}
      {section !== undefined && (
        <span className="sr-only">
          {t('section', { number: section + 1 })} {sections[section]?.title}
        </span>
      )}
    </div>
  );
}

function StageNavigation(
  props: Pick<StageProps, 'items' | 'navigation'> & {
    index: number;
    keyFor: (item: StageItem) => Key | undefined;
    onChange: (offset: number) => void;
  },
) {
  const t = useTranslations('Songs');
  const { index } = props;
  const next = props.items[index + 1];
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
      <Button
        variant="outline"
        size="icon"
        className="size-12"
        aria-label={props.navigation?.previous ?? t('previous')}
        aria-keyshortcuts="ArrowLeft"
        disabled={!index}
        onClick={() => {
          props.onChange(-1);
        }}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </Button>
      <div className="grid min-w-0 gap-1 text-center" aria-live="polite">
        <p className="text-label">
          {props.navigation?.position(index + 1, props.items.length) ??
            t('position', { current: index + 1, total: props.items.length })}
        </p>
        {next && (
          <p className="flex min-w-0 items-center justify-center gap-2 text-body-sm text-primary">
            <span className="line-clamp-2 wrap-anywhere">
              {t('up_next', { title: next.song ? next.song.title : next.title })}
              {next.cue && ` · ${next.cue}`}
            </span>
            {next.song && (
              <span className="shrink-0 rounded-xs bg-secondary px-2 py-1 text-label">
                {props.keyFor(next)}
              </span>
            )}
          </p>
        )}
      </div>
      <Button
        variant="outline"
        size="icon"
        className="size-12"
        aria-label={props.navigation?.next ?? t('next')}
        aria-keyshortcuts="ArrowRight"
        disabled={!next}
        onClick={() => {
          props.onChange(1);
        }}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </div>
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
  const context = useRef<HTMLDivElement>(null);
  const previous = useRef(props.position);
  // Wait for the new section's height before scrolling past the service notes.
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = props.position;
    const changingSection = from !== props.position && from.id === props.position.id;
    chart.current?.scrollTo(0, changingSection ? (context.current?.offsetHeight ?? 0) : 0);
  }, [props.position]);

  const index = props.items.findIndex((item) => item.id === props.position.id);
  const item = props.items[index];
  const sections = useChartSections(item?.song?.chart ?? '', item?.sequence);
  if (!item) {
    return null;
  }
  const { song, id } = item;
  const section =
    props.position.section === undefined ? undefined : sections[props.position.section]?.position;
  const keyFor = (entry: StageProps['items'][number]) =>
    entry.id === props.selected && props.performanceKey ? props.performanceKey : entry.key;
  const key = keyFor(item);
  const capo = props.preferences.capos[id] ?? 0;

  function changeSong(offset: number) {
    const target = props.items[index + offset];
    if (props.inCollection && target) {
      props.onMove({ id: target.id });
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
      const target = (section ?? -1) + (pressed === 'ArrowUp' ? -1 : 1);
      if (target >= -1 && target < sections.length) {
        props.onMove({ id, section: sections[target]?.position });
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
      className="h-dvh max-h-dvh grid-rows-[auto_minmax(12rem,1fr)_auto] gap-3 rounded-none border-none bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none sm:rounded-none sm:px-[max(2rem,calc(50vw-32rem))] sm:py-6"
      onKeyDown={navigate}
      onCloseAutoFocus={(event) => {
        // Changing songs remounts the detail view and replaces the original trigger.
        if (id !== props.selected) {
          event.preventDefault();
          document.querySelector<HTMLButtonElement>(`#stage-${CSS.escape(id)}`)?.focus();
        }
      }}
    >
      <div className="grid min-w-0 gap-2">
        <div className="flex items-start gap-1">
          <StageHeading
            item={item}
            performanceKey={key}
            capo={capo}
            section={section}
            sections={sections}
          />
          {song && (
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
          )}
          <DialogClose asChild>
            <Button size="icon" className="size-11" variant="outline" aria-label={t('close')}>
              <XIcon aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        <StageSettings
          visible={settings && Boolean(song)}
          id={settingsId}
          itemId={id}
          preferences={props.preferences}
          onPreferences={props.onPreferences}
        />
        <SaveError />
        {sections.length > 1 && (
          <SectionPicker
            sections={sections}
            section={section}
            onChange={(position) => {
              props.onMove({ id, section: position });
            }}
          />
        )}
      </div>
      <section
        ref={chart}
        aria-label={song ? t('chart') : item.title}
        aria-keyshortcuts="PageDown PageUp"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users focus and scroll long charts.
        tabIndex={0}
        className="@container min-w-0 overflow-y-auto overscroll-contain py-1"
      >
        {item.context && (
          <div ref={context} className="flow-root">
            {item.context}
          </div>
        )}
        {song && key && (
          <PerformanceChart
            song={song}
            performanceKey={key}
            capo={capo}
            chords={props.preferences.chords}
            large={props.preferences.large}
            section={section}
            sequence={item.sequence}
          />
        )}
      </section>
      {props.inCollection && (
        <StageNavigation {...props} index={index} keyFor={keyFor} onChange={changeSong} />
      )}
    </DialogContent>
  );
}

export function Stage(props: StageProps) {
  const t = useTranslations('Songs');
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<Position>({ id: props.selected });
  const current = props.items.some((item) => item.id === position.id)
    ? position
    : { id: props.selected };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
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
