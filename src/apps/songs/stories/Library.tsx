import { Button } from '@sundae/ui-web/components/button';
import {
  Dialog,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
} from '@sundae/ui-web/components/dialog';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Browse, emptyFilters } from './Browse';
import { Details } from './Details';
import { Editor } from './Editor';
import { ImportChart } from './ImportChart';
import { defaults, itemFrom, partFor } from './Model';
import type { Arrangement, Song, Setlist, Preferences } from './Model';
import { Navigation } from './Navigation';
import type { Destination } from './Navigation';
import { Permissions } from './Permissions';
import type { Loop } from './Player';
import { Print } from './Print';
import { Reader, Stage } from './Reader';
import type { ReaderAction } from './Reader';
import { blankSong, samples } from './Samples';
import type { LibraryId } from './Samples';
import { RunningOrder, SetOptions, Sets } from './Sets';
import { Sharing } from './Sharing';

type Screen =
  | Destination
  | 'song'
  | 'new'
  | 'import'
  | 'edit'
  | 'details'
  | 'stage'
  | 'print'
  | 'share';
type LibraryProps = {
  screen?: Screen;
  library?: LibraryId;
  issue?: 'failed' | 'conflict' | 'recovery';
  review?: boolean;
  mode?: 'contribute' | 'guest' | 'revoked';
  packet?: boolean;
  guitar?: boolean;
  restricted?: boolean;
  practice?: boolean;
  initialSearch?: string;
  inSet?: boolean;
  raised?: boolean;
};

function upsert<T extends { id: string }>(list: T[], item: T) {
  return list.some((row) => row.id === item.id)
    ? list.map((row) => (row.id === item.id ? item : row))
    : [item, ...list];
}

export function Library(props: LibraryProps) {
  const t = useTranslations('SongsLibrary');
  const locale = useLocale();
  const [id, setId] = useState(props.library ?? 'chapel');
  const [data, setData] = useState(() => {
    const chapel = samples('chapel', { t, locale });
    const first = chapel.sets[0]?.items[0];
    if (first && (props.guitar || props.raised)) {
      first.concert = 'A';
    }
    return {
      chapel,
      personal: samples('personal', { t, locale }),
      choir: samples('choir', { t, locale }),
    };
  });
  const catalog = data[id];
  const [screen, setScreen] = useState<Screen>(props.screen ?? 'browse');
  const [from, setFrom] = useState<Screen>(() => (props.packet ? 'order' : 'song'));
  const [mode, setMode] = useState(props.mode);
  const [filters, setFilters] = useState({ ...emptyFilters, search: props.initialSearch ?? '' });
  const [selectedSet, setSelectedSet] = useState<string | undefined>(() =>
    props.inSet || props.packet || props.screen === 'order' ? data[id].sets[0]?.id : undefined,
  );
  const [index, setIndex] = useState(0);
  const [section, setSection] = useState(0);
  const [songId, setSongId] = useState(props.restricted ? 'gather' : 'morning');
  const [arrangementId, setArrangementId] = useState('a');
  const [working, setWorking] = useState(() => blankSong(t, locale));
  const [confirm, setConfirm] = useState<{ leave: () => void }>();
  const [dialog, setDialog] = useState<'configure' | 'add'>();
  const [loops, setLoops] = useState<Partial<Record<LibraryId, Record<string, Loop | undefined>>>>(
    {},
  );
  const [preferences, setPreferences] = useState<Record<string, Preferences>>({});
  const [keys, setKeys] = useState<Record<string, string>>({});
  const returnTo = useRef(0);
  const library = t(id);
  const prefId = (s: Song, a: Arrangement) => `${id}/${s.id}/${a.id}`;
  function getSelection() {
    const set = catalog.sets.find((row) => row.id === selectedSet);
    const item = set?.items[index];
    const song =
      catalog.songs.find((row) => row.id === (item?.songId ?? songId)) ??
      catalog.songs[0] ??
      working;
    const arrangement =
      song.arrangements.find((row) => row.id === (item?.arrangement.id ?? arrangementId)) ??
      song.arrangements[0];
    if (!arrangement) {
      throw new Error('Missing sample arrangement');
    }
    function prefsFor(s: Song, a: Arrangement) {
      const guitar = props.guitar && id === 'chapel' && s.id === 'morning';
      return (
        preferences[prefId(s, a)] ?? {
          ...defaults,
          capo: guitar ? 2 : (a.capo ?? 0),
          instrument: guitar || a.capo ? 'guitar' : 'piano',
          notes: guitar ? { [t('chorus')]: t('note_sample') } : {},
        }
      );
    }
    const prefs = prefsFor(song, arrangement);
    const current = prefId(song, arrangement);
    const parts =
      set?.items.flatMap((row) => {
        const track = catalog.songs.find((s) => s.id === row.songId);
        return track
          ? [{ ...partFor(row, track), capo: prefsFor(track, row.arrangement).capo }]
          : [];
      }) ?? [];
    const individual = {
      song,
      arrangement: arrangement.revisions.length
        ? arrangement
        : { ...arrangement, source: arrangement.draft ?? arrangement.source },
      concert: keys[current] ?? (props.guitar && song.id === 'morning' ? 'A' : arrangement.key),
      capo: prefs.capo,
    };
    const part = parts[index] ?? individual;
    return { set, item, song, arrangement, part, parts, prefs, current };
  }
  const { set, item, song, arrangement, part, parts, prefs, current } = getSelection();
  const player = {
    part,
    prefs,
    onPrefs: (value: Preferences) => {
      setPreferences({ ...preferences, [current]: value });
    },
  };
  function selection() {
    return {
      library,
      parts: from === 'order' ? parts : [part],
      setName: from === 'order' ? set?.name : undefined,
      onClose: () => {
        setScreen(from);
      },
    };
  }

  function update(patch: Partial<typeof catalog>) {
    setData({ ...data, [id]: { ...catalog, ...patch } });
  }
  function saveSong(next: Song) {
    update({ songs: upsert(catalog.songs, next) });
  }
  function saveSet(next: Setlist) {
    update({ sets: upsert(catalog.sets, next) });
  }
  function openSet(next: Setlist) {
    saveSet(next);
    setSelectedSet(next.id);
    setIndex(0);
    setSection(0);
    setScreen('order');
  }
  function navigate(action: () => void) {
    if (['edit', 'details', 'new', 'import'].includes(screen)) {
      setConfirm({ leave: action });
    } else {
      action();
    }
  }
  function changeLibrary(next: LibraryId) {
    if (next === id) {
      return;
    }
    navigate(() => {
      setId(next);
      setWorking(blankSong(t, locale));
      setSongId('');
      setArrangementId('a');
      setSelectedSet(undefined);
      setFilters(emptyFilters);
      setIndex(0);
      setSection(0);
      setScreen('browse');
    });
  }
  function destination(target: Destination, value?: string) {
    navigate(() => {
      setSelectedSet(target === 'order' ? value : undefined);
      setIndex(0);
      setSection(0);
      setFilters({ ...emptyFilters, collection: target === 'browse' ? (value ?? '') : '' });
      setScreen(target);
    });
  }
  function openSong(s: Song, a: Arrangement, action?: 'edit' | 'details' | 'add') {
    returnTo.current = window.scrollY;
    setSelectedSet(undefined);
    setSongId(s.id);
    setArrangementId(a.id);
    setIndex(0);
    setSection(0);
    update({ recent: [s.id, ...catalog.recent.filter((value) => value !== s.id)] });
    setFrom(screen);
    if (action === 'add') {
      setDialog('add');
    } else {
      setScreen(action ?? 'song');
    }
  }
  function back() {
    if (set) {
      setScreen('order');
      return;
    }
    setScreen(song.archived ? 'archive' : 'browse');
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[data-song="${CSS.escape(song.id)}"]`)
        ?.focus({ preventScroll: true });
      window.scrollTo(0, returnTo.current);
    });
  }
  function handleAction(action: ReaderAction | 'sets') {
    setFrom(screen);
    if (action === 'configure' || action === 'add') {
      setDialog(action);
      return;
    }
    if (action === 'variant') {
      const variant = {
        ...arrangement,
        id: crypto.randomUUID(),
        name: t('new_arrangement'),
        draft: arrangement.source,
        revisions: [],
      };
      setWorking({ ...song, arrangements: [...song.arrangements, variant] });
      setScreen('new');
      return;
    }
    setMode(action === 'copy' ? 'contribute' : undefined);
    setScreen(action === 'copy' ? 'share' : action);
  }
  function saved(next: Song, a?: Arrangement) {
    saveSong(next);
    setSongId(next.id);
    setArrangementId(a?.id ?? arrangement.id);
    setSelectedSet(undefined);
    setSection(0);
    setScreen('song');
  }
  function openItem(next: number) {
    setIndex(next);
    setSection(0);
  }
  function editTarget() {
    if (screen === 'new') {
      return { editing: working, a: working.arrangements.at(-1) ?? arrangement };
    }
    return { editing: song, a: arrangement };
  }
  function content(page: Exclude<Screen, 'stage'>) {
    switch (page) {
      case 'browse':
      case 'archive': {
        return (
          <Browse
            songs={catalog.songs}
            recent={catalog.recent}
            archived={screen === 'archive'}
            filters={filters}
            onFilter={setFilters}
            onNew={() => {
              setWorking(blankSong(t, locale));
              setFrom(screen);
              setScreen('new');
            }}
            onImport={() => {
              setFrom(screen);
              setScreen('import');
            }}
            onOpen={openSong}
            onUpdate={saveSong}
            onDelete={(s) => {
              update({ songs: catalog.songs.filter((row) => row.id !== s.id) });
            }}
            usedIn={(s) =>
              catalog.sets
                .filter((row) => row.items.some((i) => i.songId === s.id))
                .map((row) => row.name)
            }
          />
        );
      }
      case 'song': {
        return (
          <Reader
            {...player}
            personal={id === 'personal'}
            cue={item?.cue}
            set={set}
            onBack={back}
            onAction={handleAction}
            onKey={(key) => {
              setKeys({ ...keys, [current]: key });
            }}
            onArrangement={(next) => {
              setArrangementId(next);
              setSection(0);
            }}
            onFavorite={() => {
              saveSong({ ...song, favorite: !song.favorite });
            }}
            loops={loops[id] ?? {}}
            onLoop={(key, loop) => {
              setLoops({ ...loops, [id]: { ...loops[id], [key]: loop } });
            }}
            practice={props.practice}
          />
        );
      }
      case 'edit':
      case 'new': {
        const { editing, a } = editTarget();
        return (
          <Editor
            song={editing}
            arrangement={a}
            library={library}
            state={props.issue}
            onSave={(next) => {
              saved(next, a);
            }}
            onCancel={() => {
              setScreen(from);
            }}
          />
        );
      }
      case 'import': {
        return (
          <ImportChart
            songs={catalog.songs}
            library={library}
            review={props.review}
            onSave={(next) => {
              saved(next, next.arrangements.at(-1));
            }}
            onCancel={() => {
              setScreen('browse');
            }}
          />
        );
      }
      case 'details': {
        return (
          <Details
            song={song}
            arrangement={arrangement}
            library={library}
            onSave={(next) => {
              saved(next);
            }}
            onCancel={() => {
              setScreen(from);
            }}
          />
        );
      }
      case 'team': {
        return <Permissions library={library} />;
      }
      case 'share': {
        return (
          <Sharing
            {...selection()}
            mode={mode}
            onContribute={(copy) => {
              setData({ ...data, chapel: { ...data.chapel, songs: [copy, ...data.chapel.songs] } });
            }}
          />
        );
      }
      case 'print': {
        return <Print {...selection()} view={prefs.view} size={prefs.size} />;
      }
      case 'order': {
        if (set) {
          return (
            <RunningOrder
              set={set}
              parts={parts}
              songs={catalog.songs}
              onOpen={(next) => {
                openItem(next);
                setScreen('song');
              }}
              onAction={(action) => {
                if (action === 'stage' && !set.items[index]) {
                  openItem(0);
                }
                handleAction(action);
              }}
              onChange={saveSet}
            />
          );
        }
        return null;
      }
      case 'sets': {
        return <Sets sets={catalog.sets} onSelect={openSet} />;
      }
      default: {
        return null;
      }
    }
  }
  if (screen === 'stage') {
    return (
      <Stage
        {...player}
        parts={parts.length ? parts : [part]}
        index={index}
        section={section}
        onSection={setSection}
        onSong={openItem}
        onExit={() => {
          setScreen(from);
        }}
        cue={item?.cue}
      />
    );
  }
  const active =
    set?.id ??
    (['sets', 'team', 'archive'].includes(screen) ? screen : filters.collection || 'browse');
  return (
    <Navigation
      id={id}
      active={active}
      sets={catalog.sets}
      collections={[
        ...new Set(catalog.songs.filter((s) => !s.archived).flatMap((s) => s.collections)),
      ]}
      onSwitch={changeLibrary}
      onNavigate={destination}
    >
      {content(screen)}
      {dialog === 'configure' && set && item && (
        <SetOptions
          set={set}
          song={song}
          item={item}
          onClose={() => {
            setDialog(undefined);
          }}
          onSave={(next) => {
            saveSet({ ...set, items: set.items.map((i) => (i.id === next.id ? next : i)) });
            setSection(0);
            setDialog(undefined);
          }}
        />
      )}
      {dialog === 'add' && (
        <Dialog
          open
          onOpenChange={() => {
            setDialog(undefined);
          }}
        >
          <DialogContent>
            <DialogTitle>{t('add_to')}</DialogTitle>
            <DialogDescription>
              {song.title} · {arrangement.name}
            </DialogDescription>
            {catalog.sets.map((row) => (
              <Button
                variant="outline"
                key={row.id}
                onClick={() => {
                  openSet({ ...row, items: [...row.items, itemFrom(song, arrangement)] });
                  setDialog(undefined);
                }}
              >
                {row.name}
              </Button>
            ))}
            <DialogFooter>
              <Button
                variant="ghost"
                onClick={() => {
                  setDialog(undefined);
                }}
              >
                {t('cancel')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {confirm && (
        <Dialog
          open
          onOpenChange={() => {
            setConfirm(undefined);
          }}
        >
          <DialogContent>
            <DialogTitle>{t('change_library')}</DialogTitle>
            <DialogDescription>{t('leave_info', { library })}</DialogDescription>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setConfirm(undefined);
                }}
              >
                {t('stay')}
              </Button>
              <Button
                onClick={() => {
                  confirm.leave();
                  setConfirm(undefined);
                }}
              >
                {t('leave')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Navigation>
  );
}
