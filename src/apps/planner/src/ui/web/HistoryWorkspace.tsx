import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { HistoryIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  Appearance,
  AppearancePage,
  HistoryAction,
  MusicHistory,
  PlannerView,
  SongHistory,
  SongHistoryView,
} from '../../contracts';
import { initialHistory } from '../../History';
import { Pages } from './Pagination';
import { groupHistoryDetails, useHistory } from './useHistory';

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
      <details>
        <summary className="min-h-control cursor-pointer content-center text-label text-primary">
          {t('history_help')}
        </summary>
        <p>{t('history_hint')}</p>
      </details>
    </div>
  );
}

function Events(props: { rows: Appearance[]; planLink?: Link }) {
  const t = useTranslations('Planner');
  const date = useDate();
  return (
    <ol className="divide-y divide-border text-body-sm">
      {props.rows.map((event, index) => {
        const label = [
          date(event.date),
          event.time,
          event.service,
          event.occurrence && t('item_occurrence', event.occurrence),
        ]
          .filter(Boolean)
          .join(' · ');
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
                  itemId: event.occurrence?.itemId,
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
  );
}

function Appearances(props: {
  label: string;
  page?: number;
  events?: AppearancePage;
  onPage: (page?: number) => void;
  planLink?: Link;
}) {
  const t = useTranslations('Planner');
  const summary = useRef<HTMLElement>(null);
  return (
    <details
      open={props.page !== undefined}
      onToggle={(event) => {
        if (event.currentTarget.open !== (props.page !== undefined)) {
          props.onPage(event.currentTarget.open ? 0 : undefined);
        }
      }}
    >
      <summary
        ref={summary}
        className="min-h-control cursor-pointer content-center text-label text-primary"
      >
        {props.label}
      </summary>
      {props.page !== undefined &&
        (props.events ? (
          <>
            <Events rows={props.events.rows} planLink={props.planLink} />
            {!props.events.rows.length && <p>{t('empty_history')}</p>}
            <Pages
              page={props.page}
              hasNext={props.events.hasNext}
              onPage={(page) => {
                summary.current?.focus();
                props.onPage(page);
              }}
            />
          </>
        ) : (
          <output>{t('loading')}</output>
        ))}
    </details>
  );
}

function Counts(props: { song: SongHistory }) {
  const t = useTranslations('Planner');
  const date = useDate();
  const { song } = props;
  return (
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
  );
}

function useSongHistory(props: { song: SongHistory; load: HistoryAction }, query: SongHistoryView) {
  const { arrangementId, pastPage, upcomingPage, arrangementPage = 0 } = query;
  const expanded =
    arrangementId !== undefined ||
    arrangementPage > 0 ||
    pastPage !== undefined ||
    upcomingPage !== undefined;
  const { current: report, last } = useHistory({
    query: expanded ? query : undefined,
    load: props.load,
    parent: props.song,
  });
  // Keep the selector mounted while its page loads, but never show totals
  // from a different arrangement beside the newly selected name.
  const choices = arrangementPage > 0 ? (last?.result?.songs[0] ?? props.song) : props.song;
  const previous =
    last && 'songId' in last.query && last.query.arrangementId === arrangementId
      ? last.result?.songs[0]
      : undefined;
  const song = report?.songs[0] ?? (arrangementId ? previous : props.song);
  return { song, choices, report };
}

function ArrangementSelect(props: {
  query: SongHistoryView;
  choices: SongHistory;
  onChange: (query: SongHistoryView) => void;
}) {
  const t = useTranslations('Planner');
  const { arrangementId, pastPage, upcomingPage, arrangementPage = 0 } = props.query;
  const selector = useRef<HTMLSelectElement>(null);
  if (props.choices.arrangements.length < 2 && !arrangementPage && !arrangementId) {
    return null;
  }
  const select = (id: string | undefined, page: number) => {
    props.onChange({
      songId: props.query.songId,
      arrangementId: id,
      arrangementPage: page,
      pastPage: pastPage === undefined ? undefined : 0,
      upcomingPage: upcomingPage === undefined ? undefined : 0,
    });
  };
  return (
    <>
      <Field label={t('history_arrangement')}>
        <NativeSelect
          ref={selector}
          value={arrangementId ?? ''}
          onChange={(event) => {
            select(event.target.value || undefined, arrangementPage);
          }}
        >
          <NativeSelectOption value="">{t('all')}</NativeSelectOption>
          {props.choices.arrangements.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Pages
        page={arrangementPage}
        hasNext={props.choices.moreArrangements}
        onPage={(page) => {
          selector.current?.focus();
          select(undefined, page);
        }}
      />
    </>
  );
}

function HistoryRow(props: { song: SongHistory; load: HistoryAction; planLink?: Link }) {
  const t = useTranslations('Planner');
  const [query, setQuery] = useState<SongHistoryView>({ songId: props.song.songId });
  const { pastPage, upcomingPage } = query;
  const { report, song, choices } = useSongHistory(props, query);
  if (report === null) {
    return <output>{t('unavailable')}</output>;
  }
  return (
    <div className="grid min-w-0 gap-2 py-3 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-heading-4 text-heading">{props.song.title}</h3>
        {song?.rotation && <Badge variant="secondary">{t(song.rotation)}</Badge>}
      </div>
      <ArrangementSelect query={query} choices={choices} onChange={setQuery} />
      {!song || (report && !report.songs.length) ? (
        <output>{t(report ? 'empty_history' : 'loading')}</output>
      ) : (
        <>
          <Counts song={song} />
          {song.upcoming > 0 && (
            <Appearances
              label={t('coming_count', { count: song.upcoming })}
              events={report?.songs[0]?.coming}
              page={upcomingPage}
              onPage={(page) => {
                setQuery({ ...query, upcomingPage: page });
              }}
              planLink={props.planLink}
            />
          )}
          {(song.lastPerformed ?? song.lastScheduled) && (
            <Appearances
              label={t('previous_music')}
              events={report?.songs[0]?.past}
              page={pastPage}
              onPage={(page) => {
                setQuery({ ...query, pastPage: page });
              }}
              planLink={props.planLink}
            />
          )}
        </>
      )}
    </div>
  );
}

const filters = ['all', 'introduced', 'inactive', 'upcoming'] as const;

export function HistoryWorkspace(props: {
  load: HistoryAction;
  churchName: string;
  planLink: Link;
}) {
  const t = useTranslations('Planner');
  const [query, setQuery] = useState(initialHistory);
  const results = useRef<HTMLElement>(null);
  const loadDetails = groupHistoryDetails(props.load);
  const { current: history } = useHistory({ query, load: props.load });
  return (
    <div data-private="" className="grid min-w-0 gap-4 wrap-anywhere">
      <WorkspacePageHeader heading={t('music_history')} metadata={props.churchName} />
      {history && <Range history={history} />}
      <div className="flex flex-wrap gap-3">
        <Field label={t('item_title')} className="flex-auto basis-48">
          <Input
            type="search"
            maxLength={300}
            value={query.search}
            onChange={(event) => {
              setQuery({ ...query, search: event.target.value, page: 0 });
            }}
          />
        </Field>
        <Field label={t('repertoire')}>
          <NativeSelect
            value={query.filter}
            onChange={(event) => {
              const filter = filters.find((value) => value === event.target.value);
              if (filter) {
                setQuery({ ...query, filter, page: 0 });
              }
            }}
          >
            {filters.map((value) => (
              <NativeSelectOption key={value} value={value}>
                {t(value)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <section
        ref={results}
        tabIndex={-1}
        aria-label={t('music_history')}
        aria-busy={history === undefined}
        className="grid gap-4"
      >
        {history ? (
          <>
            <div className="divide-y divide-border border-y border-border">
              {history.songs.map((song) => (
                <HistoryRow
                  key={song.songId}
                  song={song}
                  load={loadDetails}
                  planLink={props.planLink}
                />
              ))}
              {!history.songs.length && <p className="py-4">{t('empty_history')}</p>}
            </div>
            <Pages
              page={query.page}
              hasNext={history.hasNext}
              onPage={(page) => {
                results.current?.focus();
                setQuery({ ...query, page });
              }}
            />
          </>
        ) : (
          <output>{t(history === null ? 'unavailable' : 'loading')}</output>
        )}
      </section>
    </div>
  );
}

function SongReport(props: { query: SongHistoryView; load: HistoryAction }) {
  const t = useTranslations('Planner');
  const { current: data } = useHistory(props);
  if (!data) {
    return <output>{t(data === null ? 'unavailable' : 'loading')}</output>;
  }
  return (
    <div className="grid min-w-0 gap-1 border-s-2 border-primary ps-3">
      <Range history={data} />
      {data.songs[0] ? (
        <HistoryRow load={props.load} song={data.songs[0]} />
      ) : (
        <p>{t('empty_history')}</p>
      )}
    </div>
  );
}

export function SongHistoryPanel(props: { songId: string; load: HistoryAction }) {
  const t = useTranslations('Planner');
  const [query, setQuery] = useState<SongHistoryView>();
  return (
    <div data-private="" className="grid min-w-0 basis-full gap-2 text-body-sm print:hidden">
      <Button
        variant="outline"
        className="w-fit"
        aria-expanded={Boolean(query)}
        onClick={() => {
          setQuery(query ? undefined : { songId: props.songId });
        }}
      >
        <HistoryIcon aria-hidden="true" />
        {t('music_history')}
      </Button>
      {query && <SongReport query={query} load={props.load} />}
    </div>
  );
}
