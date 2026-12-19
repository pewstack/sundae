import { Badge } from '@sundae/ui-web/components/badge';
import { Button } from '@sundae/ui-web/components/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@sundae/ui-web/components/dropdown-menu';
import { NativeSelect } from '@sundae/ui-web/components/native-select';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverClose,
} from '@sundae/ui-web/components/popover';
import { Slider } from '@sundae/ui-web/components/slider';
import { Surface } from '@sundae/ui-web/components/surface';
import { Switch } from '@sundae/ui-web/components/switch';
import { Textarea } from '@sundae/ui-web/components/textarea';
import {
  ArrowLeftIcon,
  EllipsisIcon,
  MonitorPlayIcon,
  Share2Icon,
  PrinterIcon,
  FilePenLineIcon,
  StickyNoteIcon,
  SlidersHorizontalIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SkipBackIcon,
  SkipForwardIcon,
  MinimizeIcon,
  MusicIcon,
  StarIcon,
  LockKeyholeIcon,
  FilesIcon,
  ListPlusIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Cover } from './Browse';
import { Chart } from './Chart';
import { defaults, keys, sectionsOf, shift } from './Model';
import type { Part, Preferences, Setlist } from './Model';
import { Player } from './Player';
import type { Loop } from './Player';
import { KeyField, Warnings } from './Sets';

type PartProps = {
  part: Part;
  prefs: Preferences;
  onPrefs: (prefs: Preferences) => void;
};

function MyPart(props: PartProps & { onKey?: (key: string) => void }) {
  const t = useTranslations('SongsLibrary');
  const { prefs, part } = props;
  function change(patch: Partial<Preferences>) {
    props.onPrefs({ ...prefs, ...patch });
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="max-sm:px-2">
          <SlidersHorizontalIcon />
          {t('my_part')}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={t('my_part')} className="w-80">
        <h2 className="text-heading-3">{t('only_me')}</h2>
        <p className="text-caption text-subtle-foreground">{t('scope_personal')}</p>
        {props.onKey && (
          <div className="grid gap-1">
            <span className="text-label">{t('concert')}</span>
            <KeyField value={part.concert} onChange={props.onKey} />
          </div>
        )}
        <label className="grid gap-1 text-label">
          {t('instrument')}
          <NativeSelect
            value={prefs.instrument}
            onChange={(e) => {
              change({
                instrument: e.target.value,
                capo: 0,
                view: e.target.value === 'voice' ? 'lyrics' : 'both',
              });
            }}
          >
            {['piano', 'guitar', 'voice'].map((value) => (
              <option key={value} value={value}>
                {t(value)}
              </option>
            ))}
          </NativeSelect>
        </label>
        {prefs.instrument === 'guitar' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="grid content-end gap-1 text-label">
              {t('capo')}
              <NativeSelect
                value={prefs.capo}
                onChange={(e) => {
                  change({ capo: Number(e.target.value) });
                }}
              >
                {keys.map((key, i) => (
                  <option key={key} value={i}>
                    {i}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid content-end gap-1 text-label">
              {t('shapes')}
              <NativeSelect
                value={shift(part.concert, -prefs.capo)}
                onChange={(e) => {
                  change({ capo: (keys.indexOf(part.concert) - e.target.selectedIndex + 12) % 12 });
                }}
              >
                {keys.map((key) => (
                  <option key={key}>{key}</option>
                ))}
              </NativeSelect>
            </label>
          </div>
        )}
        <label className="grid gap-1 text-label">
          {t('display')}
          <NativeSelect
            value={prefs.view}
            onChange={(e) => {
              const view = e.target.value;
              if (view === 'lyrics' || view === 'both' || view === 'chords') {
                change({ view });
              }
            }}
          >
            {['both', 'lyrics', 'chords'].map((value) => (
              <option key={value} value={value}>
                {t(value)}
              </option>
            ))}
          </NativeSelect>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <div>
            {t('size')} · {prefs.size}
            <Slider
              aria-label={t('size')}
              min={14}
              max={36}
              value={[prefs.size]}
              onValueChange={([size]) => {
                change({ size: size ?? 19 });
              }}
            />
          </div>
          <div>
            {t('space')} · {prefs.spacing}
            <Slider
              aria-label={t('space')}
              min={1.1}
              max={2.2}
              step={0.1}
              value={[prefs.spacing]}
              onValueChange={([spacing]) => {
                change({ spacing: spacing ?? 1.4 });
              }}
            />
          </div>
        </div>
        <div className="flex justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              props.onPrefs({ ...defaults, notes: prefs.notes });
              props.onKey?.(part.arrangement.key);
            }}
          >
            {t('reset')}
          </Button>
          <PopoverClose asChild>
            <Button>{t('done')}</Button>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Music(props: PartProps & { section?: number; stage?: boolean }) {
  const t = useTranslations('SongsLibrary');
  const { prefs, part } = props;
  return (
    <Chart
      source={part.arrangement.source}
      from={part.arrangement.key}
      to={shift(part.concert, -part.capo)}
      view={prefs.view}
      notes={prefs.notes}
      section={props.section}
      spacing={prefs.spacing}
      size={prefs.size + (props.stage ? 8 : 0)}
      onNote={
        props.stage
          ? undefined
          : (section) => (
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={t('private_note', { section })}
                  >
                    <StickyNoteIcon />
                  </Button>
                </PopoverTrigger>
                <PopoverContent aria-label={t('private_note', { section })}>
                  <label className="grid gap-2 text-label">
                    {t('private_note', { section })}
                    <Textarea
                      value={prefs.notes[section] ?? ''}
                      onChange={(e) => {
                        props.onPrefs({
                          ...prefs,
                          notes: { ...prefs.notes, [section]: e.target.value },
                        });
                      }}
                    />
                  </label>
                  <PopoverClose asChild>
                    <Button>{t('done')}</Button>
                  </PopoverClose>
                </PopoverContent>
              </Popover>
            )
      }
    />
  );
}

export type ReaderAction =
  | 'edit'
  | 'details'
  | 'add'
  | 'print'
  | 'share'
  | 'stage'
  | 'copy'
  | 'variant'
  | 'configure';

function ReaderToolbar(props: {
  part: Part;
  set?: Setlist;
  personal: boolean;
  onBack: () => void;
  onFavorite: () => void;
  onAction: (action: ReaderAction) => void;
}) {
  const t = useTranslations('SongsLibrary');
  const { song, arrangement } = props.part;
  return (
    <div className="flex flex-wrap items-center justify-between gap-1">
      <Button variant="link" className="px-0 max-sm:size-11" onClick={props.onBack}>
        <ArrowLeftIcon />
        <span className="max-sm:sr-only">{props.set?.name ?? t('browse')}</span>
      </Button>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="max-sm:hidden"
          aria-label={t('favorite', { title: song.title })}
          aria-pressed={Boolean(song.favorite)}
          onClick={props.onFavorite}
        >
          <StarIcon className={song.favorite ? 'fill-current text-primary' : ''} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('share')}
          onClick={() => {
            props.onAction('share');
          }}
        >
          <Share2Icon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="max-sm:hidden"
          aria-label={t('print')}
          onClick={() => {
            props.onAction('print');
          }}
        >
          <PrinterIcon />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('more', { title: song.title })}>
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem className="sm:hidden" onSelect={props.onFavorite}>
              <StarIcon className={song.favorite ? 'fill-current text-primary' : ''} />
              {t('favorite', { title: song.title })}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="sm:hidden"
              onSelect={() => {
                props.onAction('print');
              }}
            >
              <PrinterIcon />
              {t('print')}
            </DropdownMenuItem>
            {!props.set && (
              <DropdownMenuItem
                className="sm:hidden"
                onSelect={() => {
                  props.onAction('edit');
                }}
              >
                <FilePenLineIcon />
                {t(arrangement.draft ? 'read_draft' : 'edit')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={() => {
                props.onAction('details');
              }}
            >
              <FilesIcon />
              {t('details')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                props.onAction('add');
              }}
            >
              <ListPlusIcon />
              {t('add_to')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                props.onAction('variant');
              }}
            >
              <MusicIcon />
              {t('new_arrangement')}
            </DropdownMenuItem>
            {props.personal && (
              <DropdownMenuItem
                onSelect={() => {
                  props.onAction('copy');
                }}
              >
                <Share2Icon />
                {t('share_copy')}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="stage"
          onClick={() => {
            props.onAction('stage');
          }}
        >
          <MonitorPlayIcon />
          {t('stage')}
        </Button>
      </div>
    </div>
  );
}

export function Reader(
  props: PartProps & {
    set?: Setlist;
    personal: boolean;
    cue?: string;
    onBack: () => void;
    onAction: (action: ReaderAction) => void;
    onArrangement: (id: string) => void;
    onKey: (key: string) => void;
    onFavorite: () => void;
    onLoop: (id: string, loop?: Loop) => void;
    loops: Record<string, Loop | undefined>;
    practice?: boolean;
  },
) {
  const t = useTranslations('SongsLibrary');
  const { song, arrangement, concert, capo } = props.part;
  const draft = !arrangement.revisions.length;
  const draftLabel = t(song.submitted ? 'submitted' : 'draft');
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4">
      <ReaderToolbar {...props} />
      <header className="flex items-center gap-4">
        <Cover song={song} large />
        <div className="grid min-w-0 gap-1">
          <h1 className="text-heading-2 text-heading sm:text-heading-1">{song.title}</h1>
          <p className="text-body-sm text-subtle-foreground">
            {[
              song.artist,
              arrangement.name,
              t('bpm', { tempo: arrangement.tempo }),
              arrangement.meter,
              draft
                ? draftLabel
                : t('version', { version: arrangement.revisions.at(-1)?.version ?? 1 }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        {!props.set && (
          <NativeSelect
            className="max-sm:max-w-42 max-sm:ps-2 max-sm:pe-8 max-sm:text-body-sm"
            value={arrangement.id}
            aria-label={t('arrangement')}
            onChange={(e) => {
              props.onArrangement(e.target.value);
            }}
          >
            {song.arrangements.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        )}
        {props.set && (
          <Button
            variant="outline"
            onClick={() => {
              props.onAction('configure');
            }}
          >
            <MusicIcon />
            {t('this_set')} · {concert}
          </Button>
        )}
        <MyPart {...props} onKey={props.set ? undefined : props.onKey} />
        {!props.set && (
          <Button
            variant="ghost"
            className="max-sm:hidden"
            onClick={() => {
              props.onAction('edit');
            }}
          >
            <FilePenLineIcon />
            {t(arrangement.draft ? 'read_draft' : 'edit')}
          </Button>
        )}
        {props.personal && (
          <Button
            variant="ghost"
            onClick={() => {
              props.onAction('copy');
            }}
          >
            {t('share_copy')}
          </Button>
        )}
      </div>
      <div className="grid gap-1 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-body-sm">
          <span className="text-subtle-foreground max-sm:text-caption">
            {t('saved_key')} · {arrangement.key}
          </span>
          <Badge>
            {t('concert')} · {concert}
          </Badge>
          {capo > 0 && (
            <span className="text-label">
              {t('shapes')} {shift(concert, -capo)} · {t('sounds', { capo, key: concert })}
            </span>
          )}
          <label className="flex min-h-11 items-center gap-2 text-label sm:ms-auto">
            <Switch
              checked={props.prefs.view !== 'lyrics'}
              onCheckedChange={(chords) => {
                props.onPrefs({ ...props.prefs, view: chords ? 'both' : 'lyrics' });
              }}
            />
            {t('show_chords')}
          </label>
        </div>
        {draft && (
          <p className="flex items-center gap-1 text-caption text-subtle-foreground">
            <LockKeyholeIcon className="size-3.5" />
            {t(song.submitted ? 'review_info' : 'draft_info')}
          </p>
        )}
        {props.cue}
        <Warnings part={props.part} />
      </div>
      <Music {...props} />
      <Player
        key={arrangement.id}
        part={props.part}
        loops={props.loops}
        onLoop={props.onLoop}
        open={props.practice}
      />
    </div>
  );
}

function focusStage(element: HTMLDivElement | null) {
  element?.focus({ preventScroll: true });
}

export function Stage(
  props: PartProps & {
    parts: Part[];
    index: number;
    section: number;
    onSection: (section: number) => void;
    onSong: (index: number) => void;
    onExit: () => void;
    cue?: string;
  },
) {
  const t = useTranslations('SongsLibrary');
  const { song, arrangement, concert, capo } = props.part;
  const [awake, setAwake] = useState(false);
  const [motion, setMotion] = useState(true);
  const [size, setSize] = useState(props.prefs.size);
  const next = props.parts[props.index + 1];
  const sections = sectionsOf(arrangement.source);
  const end = props.section >= sections.length - 1;
  function move(direction: number) {
    const target = props.section + direction;
    if (target >= 0 && target < sections.length) {
      props.onSection(target);
    } else if (props.parts[props.index + direction]) {
      props.onSong(props.index + direction);
    }
  }
  function navigate(event: React.KeyboardEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return;
    }
    if (event.key === 'ArrowRight') {
      move(1);
    } else if (event.key === 'ArrowLeft') {
      move(-1);
    } else if (event.key === 'Escape') {
      props.onExit();
    } else {
      return;
    }
    event.preventDefault();
  }
  return (
    <Surface
      onKeyDown={navigate}
      tabIndex={-1}
      ref={focusStage}
      data-theme="stage"
      className="flex min-h-[85dvh] flex-col gap-4 rounded-lg p-3 wrap-anywhere sm:gap-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={props.onExit}>
          <MinimizeIcon />
          {t('exit')}
        </Button>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline">
              <SlidersHorizontalIcon />
              <span className="max-sm:sr-only">{t('stage_options')}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent aria-label={t('stage_options')} align="end">
            <span>
              {t('size')} · {size + 8}
            </span>
            <Slider
              min={12}
              max={40}
              value={[size]}
              onValueChange={([v]) => {
                setSize(v ?? 19);
              }}
              aria-label={t('size')}
            />
            <label className="flex items-center gap-2">
              <Switch checked={awake} onCheckedChange={setAwake} />
              {t('awake')}
            </label>
            <label className="flex items-center gap-2">
              <Switch checked={motion} onCheckedChange={setMotion} />
              {t('motion')}
            </label>
          </PopoverContent>
        </Popover>
      </div>
      <div>
        <h1 className="text-heading-1">{song.title}</h1>
        <p className="text-body-lg">
          {arrangement.name} · {concert} · {t('bpm', { tempo: arrangement.tempo })} ·{' '}
          {arrangement.meter}
        </p>
        {capo > 0 && <p>{t('sounds', { capo, key: concert })}</p>}
        {props.cue && <p className="text-warning">{props.cue}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {sections.map((section, i) => (
          <Button
            key={i}
            className="max-sm:px-2"
            variant={i === props.section ? 'default' : 'secondary'}
            aria-pressed={i === props.section}
            onClick={() => {
              props.onSection(i);
            }}
          >
            {section.name || i + 1}
          </Button>
        ))}
      </div>
      <div className="flex-1" aria-live="polite">
        <Music {...props} stage prefs={{ ...props.prefs, size }} />
      </div>
      <div className="sticky bottom-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card p-3">
        <div>
          {next && (
            <p>
              {t('next_song')} · {next.song.title} · {next.concert}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            disabled={!props.index}
            aria-label={t('previous_song')}
            onClick={() => {
              props.onSong(props.index - 1);
            }}
          >
            <SkipBackIcon />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={!props.section && !props.index}
            aria-label={t('previous')}
            onClick={() => {
              move(-1);
            }}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            size="icon"
            aria-label={t('next')}
            disabled={end && !next}
            onClick={() => {
              move(1);
            }}
          >
            <ChevronRightIcon />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={!next}
            aria-label={t('next_song')}
            onClick={() => {
              props.onSong(props.index + 1);
            }}
          >
            <SkipForwardIcon />
          </Button>
        </div>
      </div>
    </Surface>
  );
}
