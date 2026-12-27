import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import { Progress } from '@sundae/design-system/components/progress';
import { TableCell, TableRow } from '@sundae/design-system/components/table';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArrowUpRightIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
  EllipsisIcon,
  UsersIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Coverage, PlanSummary } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { localDate } from '../../Schedule';
import { AgendaTasks } from './AgendaTasks';
import type { OpenPlan } from './AgendaTasks';
import { CancelledBadge } from './PlanGroups';

function Volunteers(props: { coverage: Coverage }) {
  const t = useTranslations('Planner');
  const { accepted, required } = props.coverage;
  if (!required) {
    return <span className="text-caption text-subtle-foreground">{t('no_positions')}</span>;
  }
  const numbers = { count: accepted, total: required };
  return (
    <div className="flex items-center gap-2" data-numeric>
      <span aria-hidden="true">{t('coverage_ratio', numbers)}</span>
      <Progress
        value={accepted}
        max={required}
        aria-label={t('coverage_count', numbers)}
        className="w-16 max-w-24 min-w-0 bg-timeline/60 @2xl/plans:flex-1"
      />
    </div>
  );
}

function PlanActions(props: {
  titleId: string;
  canViewTeam: boolean;
  onOpen: () => void;
  onTeam: () => void;
  onDetails: () => void;
}) {
  const t = useTranslations('Planner');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className="relative z-10 focus-visible:-outline-offset-2"
          variant="ghost"
          size="icon"
          aria-label={t('plan_actions')}
          aria-describedby={props.titleId}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={props.onOpen}>
          <ArrowUpRightIcon aria-hidden="true" />
          {t('open_plan')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={props.onDetails}>
          <CalendarDaysIcon aria-hidden="true" />
          {t('plan_details')}
        </DropdownMenuItem>
        {props.canViewTeam && (
          <DropdownMenuItem onSelect={props.onTeam}>
            <UsersIcon aria-hidden="true" />
            {t('teams_tab')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type RowProps = {
  plan: PlanSummary;
  service: string;
  showService: boolean;
  timezone: string;
  rights: PlannerRights;
  staffing: boolean;
  archived: boolean;
  columns: number;
  open: OpenPlan;
};

function RowDetails(props: RowProps & { day: string; clock: string; onOpen: () => void }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, service } = props;
  const next = plan.nextService;
  const date = format.dateTime(new Date(props.day), { dateStyle: 'full', timeZone: 'UTC' });
  const others = next?.otherServices.map(({ date: day, time }) =>
    day === props.day
      ? time
      : `${format.dateTime(new Date(day), { dateStyle: 'medium', timeZone: 'UTC' })} · ${time}`,
  );
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid gap-0.5">
          <span className="font-medium">
            {[date, props.clock, plan.venue].filter(Boolean).join(' · ')}
          </span>
          <span className="text-subtle-foreground">
            {[
              service,
              plan.series,
              plan.theme,
              next && next.timezone !== props.timezone && next.timezone.replaceAll('_', ' '),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {others && others.length > 0 && (
            <span>{t('other_service_times', { times: format.list(others) })}</span>
          )}
        </div>
        <Button variant="outline" data-preserve-workspace-scroll="" onClick={props.onOpen}>
          {t('open_plan')}
          <ArrowUpRightIcon aria-hidden="true" />
        </Button>
      </div>
      {!plan.cancelled && !props.archived && (
        <AgendaTasks plan={plan} service={service} rights={props.rights} open={props.open} />
      )}
    </div>
  );
}

export function AgendaRow(props: RowProps) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan } = props;
  const next = !plan.cancelled && plan.nextService;
  const [expanded, setExpanded] = useState(false);
  const titleId = `plan-title-${plan.id}`;
  const detailsId = `plan-details-${plan.id}`;
  const clock = next
    ? format.dateTime(new Date(next.start), {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: next.timezone,
      })
    : format.list(plan.services);
  const serviceDay = next ? localDate(next.timezone, new Date(next.start)) : plan.date;
  const day = format.dateTime(new Date(serviceDay), {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  function open() {
    props.open(next ? { serviceId: next.serviceId } : undefined);
  }

  function toggleDetails() {
    setExpanded(!expanded);
  }

  return (
    <>
      <TableRow
        className={cn(
          'relative wrap-anywhere @max-2xl/plans:flex @max-2xl/plans:flex-wrap @max-2xl/plans:items-center @max-2xl/plans:gap-x-3 @max-2xl/plans:gap-y-1 @max-2xl/plans:px-11 @max-2xl/plans:py-2 @max-2xl/plans:[&>td]:p-0 @2xl/plans:h-10',
          expanded && 'bg-accent/50',
        )}
      >
        <TableCell className="p-0 @max-2xl/plans:absolute @max-2xl/plans:start-0 @max-2xl/plans:top-1">
          <Button
            variant="ghost"
            size="icon"
            className="relative z-10 focus-visible:-outline-offset-2"
            aria-label={t('plan_details')}
            aria-describedby={titleId}
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            onClick={toggleDetails}
          >
            <ChevronRightIcon aria-hidden="true" className={expanded ? 'rotate-90' : undefined} />
          </Button>
        </TableCell>
        <TableCell>
          <div className="flex flex-wrap items-center gap-1.5">
            <time className="inline-flex items-center gap-1.5" dateTime={serviceDay}>
              <CalendarDaysIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-subtle-foreground"
              />
              {day}
            </time>
            {next && (
              <Badge variant="success" title={t('next_service')}>
                {t('next_badge')}
              </Badge>
            )}
          </div>
        </TableCell>
        <TableCell data-numeric>{clock}</TableCell>
        <TableCell className="@max-2xl/plans:basis-full">
          <button
            id={`plan-${plan.id}`}
            data-preserve-workspace-scroll=""
            type="button"
            className="flex cursor-pointer flex-wrap items-center gap-1 text-start text-heading-4 font-semibold text-heading after:absolute after:inset-0 hover:text-primary @5xl/plans:text-heading-3"
            onClick={open}
          >
            {next && <span className="sr-only">{t('open_plan')} </span>}
            <span id={titleId}>{plan.title || props.service}</span>
            {plan.cancelled && <CancelledBadge />}
          </button>
          {plan.title && props.showService && (
            <span className="block text-caption text-subtle-foreground">{props.service}</span>
          )}
        </TableCell>
        <TableCell className="@max-2xl/plans:basis-full @max-2xl/plans:text-subtle-foreground">
          {plan.venue || t('no_venue')}
        </TableCell>
        {props.staffing && (
          <TableCell>{plan.coverage && <Volunteers coverage={plan.coverage} />}</TableCell>
        )}
        <TableCell className="p-0 @max-2xl/plans:absolute @max-2xl/plans:end-0 @max-2xl/plans:top-1">
          <PlanActions
            titleId={titleId}
            canViewTeam={props.rights.canViewTeam && !props.archived}
            onOpen={open}
            onTeam={() => {
              props.open({ panel: 'teams', serviceId: next ? next.serviceId : undefined });
            }}
            onDetails={toggleDetails}
          />
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow id={detailsId} className="bg-accent/30 @max-2xl/plans:block">
          <TableCell colSpan={props.columns} className="py-2 @max-2xl/plans:block @4xl/plans:ps-10">
            <RowDetails {...props} day={serviceDay} clock={clock} onOpen={open} />
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
