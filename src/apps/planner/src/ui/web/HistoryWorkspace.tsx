import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { HistoryIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  Appearance,
  HistoryAction,
  MusicHistory,
  PlannerView,
  SongHistory,
} from '../../contracts';
import { summarizeSong } from '../../History';

type Link = (view: PlannerView) => string;

function useDate() {
  const format = useFormatter();
  return (value: string) =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeZone: 'UTC' });
}

function Range(props: { history: MusicHistory }) {
  const t = useTranslations('Planner');
  const date = useDate();
  return (
    <div className="grid gap-1 text-body-sm text-subtle-foreground">
      <strong className="text-primary">
        {t('history_range', {
          from: date(props.history.from),
          through: date(props.history.through),
        })}
      </strong>
      <p>{t('history_hint')}</p>
    </div>
  );
}

function Events(props: { rows: Appearance[]; planLink?: Link }) {
  const t = useTranslations('Planner');
  const date = useDate();
  const [limit, setLimit] = useState(12);
  return (
    <>
      <ol className="divide-y divide-border text-body-sm">
        {props.rows.slice(0, limit).map((event, index) => {
          const label = [date(event.date), event.time, event.service].join(' · ');
          return (
            <li key={index} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
              <Badge variant={event.evidence === 'performed' ? 'published' : 'outline'}>
                {t(event.added ? 'performed_added' : event.evidence)}
              </Badge>
              {props.planLink && !event.archived ? (
                <a
                  className="text-primary underline underline-offset-2"
                  href={props.planLink({
                    tab: event.evidence === 'upcoming' ? 'upcoming' : 'past',
                    page: 0,
                    plan: event.planId,
                    serviceId: event.serviceId,
                    published: true,
                  })}
                >
                  {label}
                </a>
              ) : (
                <span>{label}</span>
              )}
              <span>
                {[
                  t('arrangement_revision', { name: event.arrangement, revision: event.revision }),
                  event.key,
                  event.leader,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </li>
          );
        })}
      </ol>
      {limit < props.rows.length && (
        <Button
          variant="link"
          onClick={() => {
            setLimit(limit + 12);
          }}
        >
          {t('show_more')}
        </Button>
      )}
    </>
  );
}

function HistoryRow(props: { history: MusicHistory; song: SongHistory; planLink?: Link }) {
  const t = useTranslations('Planner');
  const date = useDate();
  const [selected, setSelected] = useState('');
  const choices = new Map(
    props.song.appearances.map((event) => [event.arrangementId, event.arrangement]),
  );
  const song = choices.has(selected)
    ? summarizeSong(
        {
          ...props.song,
          appearances: props.song.appearances.filter((event) => event.arrangementId === selected),
        },
        props.history,
      )
    : props.song;
  const upcoming = song.appearances.filter((row) => row.evidence === 'upcoming');
  const past = song.appearances.filter((row) => row.evidence !== 'upcoming').toReversed();
  return (
    <div className="grid min-w-0 gap-2 py-3 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-heading-4 text-heading">{song.title}</h3>
        {song.rotation && <Badge variant="secondary">{t(song.rotation)}</Badge>}
      </div>
      {choices.size > 1 && (
        <Field label={t('history_arrangement')}>
          <NativeSelect
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value);
            }}
          >
            <NativeSelectOption value="">{t('all')}</NativeSelectOption>
            {[...choices].map(([id, name]) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-body-sm">
        <div>
          <dt className="text-caption text-subtle-foreground">{t('last_scheduled')}</dt>
          <dd>{song.lastScheduled ? date(song.lastScheduled) : t('no_record')}</dd>
        </div>
        <div>
          <dt className="text-caption text-subtle-foreground">{t('last_performed')}</dt>
          <dd>{song.lastPerformed ? date(song.lastPerformed) : t('no_record')}</dd>
        </div>
        <div>
          <dt className="text-caption text-subtle-foreground">{t('recent_count')}</dt>
          <dd>
            {t('history_counts', {
              scheduled: song.scheduled,
              performed: song.performed,
            })}
          </dd>
        </div>
      </dl>
      {upcoming.length > 0 && (
        <details open>
          <summary className="cursor-pointer text-label text-primary">
            {t('coming_count', { count: song.upcoming })}
          </summary>
          <Events rows={upcoming} planLink={props.planLink} />
        </details>
      )}
      {past.length > 0 && (
        <details>
          <summary className="cursor-pointer text-label text-primary">
            {t('previous_music')}
          </summary>
          <Events rows={past} planLink={props.planLink} />
        </details>
      )}
    </div>
  );
}

export function HistoryWorkspace(props: {
  history: MusicHistory;
  churchName: string;
  planLink: Link;
}) {
  const t = useTranslations('Planner');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(20);
  const songs = props.history.songs.filter(
    (song) =>
      (filter === 'all' || filter === song.rotation || (filter === 'upcoming' && song.upcoming)) &&
      song.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  return (
    <div data-private="" className="grid min-w-0 gap-4 wrap-anywhere">
      <WorkspacePageHeader heading={t('music_history')} metadata={props.churchName} />
      <Range history={props.history} />
      <div className="flex flex-wrap gap-3">
        <Field label={t('item_title')} className="flex-auto basis-48">
          <Input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </Field>
        <Field label={t('repertoire')}>
          <NativeSelect
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
            }}
          >
            {(['all', 'introduced', 'inactive', 'upcoming'] as const).map((value) => (
              <NativeSelectOption key={value} value={value}>
                {t(value)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="divide-y divide-border border-y border-border">
        {songs.slice(0, limit).map((song) => (
          <HistoryRow
            history={props.history}
            key={song.songId}
            song={song}
            planLink={props.planLink}
          />
        ))}
        {!songs.length && <p className="py-4">{t('empty_history')}</p>}
      </div>
      {limit < songs.length && (
        <Button
          variant="outline"
          onClick={() => {
            setLimit(limit + 20);
          }}
        >
          {t('show_more')}
        </Button>
      )}
    </div>
  );
}

function SongReport(props: { songId: string; load: HistoryAction }) {
  const t = useTranslations('Planner');
  const [data, setData] = useState<MusicHistory | null>();
  const load = useEffectEvent(async () => await props.load(props.songId));
  // Songs can stay open while a Planner grant changes independently.
  useEffect(() => {
    let generation = 0;
    async function refresh() {
      generation += 1;
      const current = generation;
      const result = await load().catch(() => null);
      if (current === generation) {
        setData(result);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      generation += 1;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  if (!data) {
    return <output>{t(data === null ? 'unavailable' : 'loading')}</output>;
  }
  return (
    <div className="grid min-w-0 gap-1 border-s-2 border-primary ps-3">
      <Range history={data} />
      {data.songs[0] ? (
        <HistoryRow history={data} song={data.songs[0]} />
      ) : (
        <p>{t('empty_history')}</p>
      )}
    </div>
  );
}

export function SongHistoryPanel(props: { songId: string; load: HistoryAction }) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  return (
    <div data-private="" className="grid min-w-0 basis-full gap-2 text-body-sm print:hidden">
      <Button
        variant="outline"
        className="w-fit"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <HistoryIcon aria-hidden="true" />
        {t('music_history')}
      </Button>
      {open && <SongReport {...props} />}
    </div>
  );
}
