import { Button } from '@sundae/design-system/components/button';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  FilePenLineIcon,
  SendIcon,
  UserRoundSearchIcon,
  UsersIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Coverage, PlannerSnapshot, PlannerView, PlanSummary } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { mayAssign } from '../../permissions';
import { localDate } from '../../Schedule';
import { PlanStatus } from './PlanGroups';
import { SeriesArt } from './SeriesArt';
import type { PlanNavigation } from './usePlanNavigation';

type Entry = {
  plan: PlanSummary;
  service: string;
  open: (target?: Pick<PlannerView, 'panel' | 'positionId' | 'serviceId'>) => void;
};

function ServiceDate(props: { date: string }) {
  const format = useFormatter();
  return (
    <time className="text-heading-3 text-heading" dateTime={props.date}>
      {format.dateTime(new Date(props.date), {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })}
    </time>
  );
}

function NextService(props: Entry & { timezone: string }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, service } = props;
  const next = plan.nextService;
  if (!next) {
    return null;
  }
  const timeZone = next.timezone;
  const start = new Date(next.start);
  const day = localDate(timeZone, start);
  const clock = format.dateTime(start, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });
  const others = next.otherServices.map(({ date, time }) =>
    date === day
      ? time
      : `${format.dateTime(new Date(date), { dateStyle: 'medium', timeZone: 'UTC' })} · ${time}`,
  );
  const title = plan.title || service;
  return (
    <section className="grid gap-3 pb-5">
      <h2 className="text-caption-bold tracking-[0.16em] text-primary uppercase">
        {t('next_service')}
      </h2>
      <div className="grid items-start gap-3 @2xl/plans:grid-cols-[35%_1fr_auto] @2xl/plans:gap-5">
        <SeriesArt
          series={plan.series?.trim() ? plan.series : service}
          className="aspect-[3/1] w-full rounded-lg"
        />
        <div className="grid min-w-0 gap-1 text-body-md @2xl/plans:pt-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1">
            <h3 className="text-heading-1 text-heading @4xl/plans:text-[1.75rem]">{title}</h3>
            <PlanStatus plan={plan} />
          </div>
          <p data-numeric>
            <time className="font-semibold text-heading" dateTime={start.toISOString()}>
              {format.dateTime(start, { dateStyle: 'full', timeZone })} · {clock}
            </time>
            {next.venue && <> · {next.venue}</>}
          </p>
          <p className="empty:hidden">
            {[plan.title && service, timeZone !== props.timezone && timeZone.replaceAll('_', ' ')]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {others.length > 0 && (
            <p className="text-body-sm text-subtle-foreground" data-numeric>
              {t('other_service_times', { times: format.list(others) })}
            </p>
          )}
        </div>
        <Button
          variant="outline"
          id={`plan-${plan.id}`}
          className="justify-self-start border-primary text-primary @2xl/plans:mt-1"
          data-preserve-workspace-scroll=""
          onClick={() => {
            props.open({ serviceId: next.serviceId });
          }}
        >
          {t('open_plan')}
          <ArrowUpRightIcon aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}

function Task(props: {
  icon: React.ReactNode;
  label: string;
  context: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <li>
      <Button
        variant="ghost"
        data-preserve-workspace-scroll=""
        className="grid w-full grid-cols-[auto_1fr] items-center justify-start gap-x-4 gap-y-1 px-2 py-2 text-start text-body-sm font-normal text-foreground @xl/plans:grid-cols-[auto_1.25fr_1fr_0.65fr] @4xl/plans:text-body-md"
        onClick={props.onClick}
      >
        {props.icon}
        <span className="font-semibold text-heading">{props.label}</span>
        <span className="col-start-2 text-subtle-foreground @xl/plans:col-auto">
          {props.context}
        </span>
        <span className="col-start-2 flex items-center gap-1.5 font-semibold text-primary @xl/plans:col-auto @xl/plans:justify-self-end">
          {props.action}
          <ArrowRightIcon aria-hidden="true" />
        </span>
      </Button>
    </li>
  );
}

function Attention(props: Entry & { rights: PlannerRights }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, rights, open } = props;
  const [expanded, setExpanded] = useState(false);
  const staffing = rights.canViewTeam && plan.nextService?.staffing;
  const vacancies = staffing && mayAssign(rights) ? staffing.vacancies : [];
  const requests =
    staffing && (rights.canSendRequests || rights.canRequestLed) && staffing.requests;
  const changes = rights.canPublish && plan.publication === 'unpublished_changes';
  if (!vacancies.length && !requests && !changes) {
    return null;
  }
  return (
    <section className="border-t border-border pt-3 pb-4">
      <h2 className="pb-1 text-heading-2 text-heading @4xl/plans:text-xl">
        {t('needs_attention')}
      </h2>
      <ul className="divide-y divide-border">
        {vacancies.slice(0, expanded ? undefined : 3).map((row) => (
          <Task
            key={row.id}
            icon={<UserRoundSearchIcon aria-hidden="true" className="size-5" />}
            label={t('needs_volunteer', { name: row.name })}
            context={[row.group, format.list(row.services)].filter(Boolean).join(' · ')}
            action={t('find_volunteer')}
            onClick={() => {
              open({ panel: 'teams', positionId: row.id, serviceId: row.serviceId });
            }}
          />
        ))}
        {vacancies.length > 3 && (
          <li>
            <Button
              variant="link"
              aria-expanded={expanded}
              onClick={() => {
                setExpanded(!expanded);
              }}
            >
              {expanded
                ? t('fewer_positions')
                : t('more_positions', { count: vacancies.length - 3 })}
            </Button>
          </li>
        )}
        {requests && (
          <Task
            icon={<SendIcon aria-hidden="true" className="size-5" />}
            label={t('requests_ready', { count: requests.count })}
            context={requests.group ?? props.service}
            action={t('review_requests')}
            onClick={() => {
              open({ panel: 'teams', positionId: requests.positionId });
            }}
          />
        )}
        {changes && (
          <Task
            icon={<FilePenLineIcon aria-hidden="true" className="size-5" />}
            label={t('changed_since_publication')}
            context={props.service}
            action={t('review')}
            onClick={() => {
              open({ panel: 'review' });
            }}
          />
        )}
      </ul>
    </section>
  );
}

function Confirmation(props: { coverage: Coverage }) {
  const t = useTranslations('Planner');
  const { accepted, required } = props.coverage;
  const complete = required > 0 && accepted === required;
  const Icon = accepted ? ClockIcon : UsersIcon;
  return (
    <span className="flex items-center gap-2" data-numeric>
      {complete ? (
        <CircleCheckIcon aria-hidden="true" className="text-success" />
      ) : (
        <Icon aria-hidden="true" className={accepted ? 'text-warning' : undefined} />
      )}
      {required ? t('coverage_count', { count: accepted, total: required }) : t('no_positions')}
    </span>
  );
}

function AgendaRow(props: Entry & { staffing: boolean }) {
  const format = useFormatter();
  const { plan, service } = props;
  return (
    <li>
      <Button
        id={`plan-${plan.id}`}
        variant="ghost"
        data-preserve-workspace-scroll=""
        className={cn(
          'grid w-full grid-cols-[1fr_auto] gap-x-3 gap-y-1 px-0.5 py-2 text-start text-body-sm font-normal text-foreground @lg/plans:gap-x-4',
          props.staffing
            ? '@3xl/plans:grid-cols-[1fr_1.6fr_1.2fr_0.9fr_auto]'
            : '@3xl/plans:grid-cols-[1fr_2fr_1fr_auto]',
        )}
        onClick={() => {
          props.open();
        }}
      >
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 @3xl/plans:grid">
          <ServiceDate date={plan.date} />
          <span className="text-subtle-foreground" data-numeric>
            {format.list(plan.services)}
          </span>
        </span>
        <span className="col-start-1 flex items-center justify-between gap-3 @3xl/plans:col-auto">
          <span className="grid gap-0.5">
            <span className="font-medium">{plan.title || service}</span>
            {plan.title && plan.title !== service && (
              <span className="text-caption text-subtle-foreground">{service}</span>
            )}
          </span>
          <SeriesArt
            series={plan.series}
            className="hidden aspect-[3/1] size-auto w-1/3 max-w-32 rounded-sm @3xl/plans:block"
          />
        </span>
        {props.staffing && (
          <span className="col-start-1 empty:hidden @3xl/plans:col-auto @3xl/plans:empty:block">
            {plan.coverage && <Confirmation coverage={plan.coverage} />}
          </span>
        )}
        <span className="col-start-1 @3xl/plans:col-auto">
          <PlanStatus plan={plan} />
        </span>
        <ChevronRightIcon
          aria-hidden="true"
          className="col-start-2 row-start-1 @3xl/plans:col-auto @3xl/plans:row-auto"
        />
      </Button>
    </li>
  );
}

export function ServiceAgenda(props: {
  snapshot: PlannerSnapshot;
  view: PlannerView;
  rights: PlannerRights;
  canViewDrafts: boolean;
  navigation: PlanNavigation;
}) {
  const t = useTranslations('Planner');
  const { plans, types } = props.snapshot;
  const { view } = props;
  const next =
    view.tab === 'upcoming' && view.page === 0
      ? plans.find((plan) => plan.nextService && !plan.cancelled)
      : undefined;
  const rows = plans.filter((row) => row !== next);
  const staffing =
    props.canViewDrafts && props.rights.canViewTeam && rows.some((row) => row.coverage);
  function entry(plan: PlanSummary): Entry {
    return {
      plan,
      service:
        plan.serviceName ??
        types.find((type) => type.id === plan.serviceTypeId)?.name ??
        t('service_type'),
      open(target) {
        props.navigation.open({ plan: plan.id, page: view.page, ...target });
      },
    };
  }
  return (
    <>
      {next && (
        <div>
          <NextService {...entry(next)} timezone={props.snapshot.timezone} />
          {props.canViewDrafts && (
            <Attention key={next.id} {...entry(next)} rights={props.rights} />
          )}
        </div>
      )}
      {rows.length > 0 && (
        <section className={cn(next && 'border-t border-border pt-3')}>
          <h2 className="pb-1 text-heading-2 text-heading @4xl/plans:text-xl">
            {view.tab === 'upcoming' ? t('coming_up') : t(view.tab)}
          </h2>
          <ul className="divide-y divide-border">
            {rows.map((plan) => (
              <AgendaRow key={plan.id} {...entry(plan)} staffing={staffing} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
