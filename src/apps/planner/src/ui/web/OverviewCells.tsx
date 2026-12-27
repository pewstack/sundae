import { Badge } from '@sundae/design-system/components/badge';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Progress } from '@sundae/design-system/components/progress';
import { TableCell, TableHead } from '@sundae/design-system/components/table';
import { cn } from '@sundae/design-system/lib/utils';
import { PlusIcon } from 'lucide-react';
import { useId } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  MusicPlacement,
  OverviewPlan,
  OverviewReturn,
  OverviewRole,
  OverviewService,
  OverviewSong,
  PlannerView,
} from '../../contracts';
import { selectionLimit } from '../../contracts';
import { musicReadiness } from '../../MultiWeek';
import { includesService } from '../../Order';
import { dateAtOffset, localDate } from '../../Schedule';
import { appliesToService, positionGroup, serviceScope } from '../../Volunteers';
import { StaffingCell } from './MatrixEditor';
import { SeriesArt } from './SeriesArt';
import { Initials, ResponseBadge } from './TeamControls';

export type MatrixLinks = {
  planLink: (view: PlannerView) => string;
  canEditOrder: boolean;
  returnTo: OverviewReturn;
};

type Target = Pick<PlannerView, 'panel' | 'serviceId' | 'itemId' | 'positionId'>;

function roleKey(role: OverviewRole) {
  return role.teamId
    ? JSON.stringify([role.teamId, role.teamPositionId, role.seat])
    : JSON.stringify([positionGroup(role.group), role.name]);
}

type Slot = 'opening' | MusicPlacement | 'additional_songs';

type SongGroup = { services: OverviewService[]; items: OverviewSong[] };

function sameServices(a: OverviewService[], b: OverviewService[]) {
  return a === b || (a.length === b.length && a.every((service, i) => service === b[i]));
}

function songSlots(music: OverviewSong[], services: OverviewService[]) {
  const slots: Record<Slot, SongGroup[]> = {
    opening: [],
    response: [],
    closing: [],
    additional_songs: [],
  };
  const openings = Map.groupBy(services, (service) => service.openingId);
  let splitMusic = false;

  // Keep the order of consecutive songs, even when their service scopes overlap.
  function add(slot: Slot, entry: { item: OverviewSong; times: OverviewService[] }) {
    const { item, times } = entry;
    if (!times.length) {
      return;
    }
    const last = slots[slot].at(-1);
    if (last && sameServices(last.services, times)) {
      last.items.push(item);
    } else {
      slots[slot].push({ services: times, items: [item] });
    }
  }

  for (const item of music) {
    const included = item.serviceIds
      ? services.filter((service) => includesService(item, service.serviceId))
      : services;
    if (included.length !== services.length) {
      splitMusic = true;
    }
    const opening = openings.get(item.id);
    if (opening) {
      add('opening', { item, times: opening });
    }
    if (item.placement) {
      add(item.placement, { item, times: included });
    } else {
      const times = opening
        ? included.filter((service) => service.openingId !== item.id)
        : included;
      add('additional_songs', { item, times });
    }
  }
  return { slots, splitMusic };
}

export type ColumnSelection = {
  ids: string[];
  available: Set<string>;
  onToggle: (id: string) => void;
};

export function overviewColumn(
  plan: OverviewPlan,
  links: MatrixLinks & { selection: ColumnSelection },
) {
  const view: PlannerView = {
    tab:
      dateAtOffset(plan.date, Math.max(0, ...plan.services.map((slot) => slot.dayOffset ?? 0))) <
      localDate(plan.timezone)
        ? 'past'
        : 'upcoming',
    page: 0,
    plan: plan.id,
    returnTo: links.returnTo,
  };
  const services = plan.services.toSorted(
    (a, b) => (a.dayOffset ?? 0) - (b.dayOffset ?? 0) || a.time.localeCompare(b.time),
  );
  return {
    plan,
    services,
    ...songSlots(plan.music, services),
    previous: plan.date < links.returnTo.from,
    selectable: links.selection.available.has(plan.id),
    checked: links.selection.ids.includes(plan.id),
    showService: !links.returnTo.serviceTypeId,
    showYear: plan.date.slice(0, 4) !== links.returnTo.from.slice(0, 4),
    canEditOrder: links.canEditOrder,
    link: (target: Target = {}) => links.planLink({ ...view, ...target }),
  };
}

export type OverviewColumn = ReturnType<typeof overviewColumn>;

export function PlanHeading(props: { column: OverviewColumn; selection: ColumnSelection }) {
  const format = useFormatter();
  const t = useTranslations('Planner');
  const { plan, link, checked, showYear } = props.column;
  const { selection } = props;
  const date = format.dateTime(new Date(plan.date), {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: showYear ? 'numeric' : undefined,
  });
  const label = [date, plan.title, plan.service].filter(Boolean).join(' · ');
  return (
    <TableHead
      data-plan={plan.id}
      className={cn(
        'border-s border-border px-2 pb-0 align-top',
        checked ? 'rounded-t-sm bg-accent' : 'bg-sheet',
      )}
    >
      <div className="@container flex items-start gap-2 pointer-coarse:gap-3">
        {props.column.selectable && (
          <Checkbox
            className="mt-0.5 border-heading pointer-coarse:mt-3 pointer-coarse:size-5"
            checked={checked}
            disabled={!checked && selection.ids.length >= selectionLimit}
            aria-label={t('select_column', {
              plan: [label, plan.services.map((slot) => slot.time).join(' / ')].join(' · '),
            })}
            onCheckedChange={() => {
              selection.onToggle(plan.id);
            }}
          />
        )}
        <a
          href={link()}
          aria-label={label}
          className="grid min-h-target min-w-0 rounded-sm hover:text-primary hover:underline"
        >
          <time className="text-heading-3" dateTime={plan.date}>
            {date}
          </time>
          <span className="text-body-sm font-normal">{plan.title || plan.service}</span>
        </a>
        <SeriesArt
          fallback
          series={plan.series}
          className="ms-auto hidden aspect-[3/1] w-1/3 max-w-30 shrink-0 rounded-sm @xs:block"
        />
      </div>
    </TableHead>
  );
}

export function PlanTimes(props: { column: OverviewColumn }) {
  const t = useTranslations('Planner');
  const { plan, services, previous, link, checked, showService } = props.column;
  return (
    <TableCell
      data-plan={plan.id}
      className={cn(
        'border-s border-border px-2 pt-0 align-top',
        checked ? 'rounded-b-sm bg-accent' : 'bg-sheet',
        props.column.selectable && 'pointer-fine:ps-8',
      )}
    >
      <div
        className="flex flex-wrap items-center gap-x-1 text-caption text-subtle-foreground"
        data-numeric
      >
        {showService && plan.title && <span>{plan.service}</span>}
        {services.map((service) => (
          <a
            key={service.serviceId}
            className="inline-flex min-h-target min-w-target items-center rounded-sm hover:text-primary hover:underline"
            href={link({ serviceId: service.serviceId })}
          >
            {service.time}
          </a>
        ))}
        <span>{plan.timezone.replaceAll('_', ' ')}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {previous && <Badge variant="secondary">{t('previous_period')}</Badge>}
        {plan.cancelled && <Badge variant="destructive">{t('cancelled')}</Badge>}
      </div>
    </TableCell>
  );
}

function Absent(props: { time?: string }) {
  const t = useTranslations('Planner');
  return (
    <span className="text-subtle-foreground">
      <span aria-hidden="true">—</span>
      <span className="sr-only">
        {props.time ? t('not_included', { time: props.time }) : t('not_planned')}
      </span>
    </span>
  );
}

// Only merge services when they lead to the same value and the same underlying records.
function ByService(props: {
  column: OverviewColumn;
  identity: (service: OverviewService) => string | undefined;
  children: (service: OverviewService, timeLabel?: string) => React.ReactNode;
}): React.ReactNode {
  const id = useId();
  const { services } = props.column;
  const [first] = services;
  if (!first) {
    return <Absent />;
  }
  const value = props.identity(first);
  if (services.every((service) => props.identity(service) === value)) {
    return props.children(first) ?? <Absent />;
  }
  return (
    <div className="grid gap-1">
      {services.map((service) => (
        <div key={service.serviceId} className="grid grid-cols-[auto_1fr] items-baseline gap-2">
          <span
            id={`${id}-${service.serviceId}`}
            className="text-caption-bold text-subtle-foreground"
            data-numeric
          >
            {service.time}
          </span>
          <div className="min-w-0">
            {props.children(service, `${id}-${service.serviceId}`) ?? (
              <Absent time={service.time} />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

const cellLink =
  'flex min-h-target flex-wrap items-center gap-x-1.5 gap-y-1 rounded-sm hover:text-primary hover:underline';

export function Reading(props: { column: OverviewColumn }) {
  return (
    <ByService column={props.column} identity={(service) => service.reading}>
      {(service, timeLabel) =>
        service.reading ? (
          <a
            className={cellLink}
            aria-describedby={timeLabel}
            href={props.column.link({ panel: 'order', serviceId: service.serviceId })}
          >
            {service.reading}
          </a>
        ) : null
      }
    </ByService>
  );
}

function SongLink(props: {
  timeLabel?: string;
  item: OverviewSong;
  column: OverviewColumn;
  serviceId: string;
}) {
  const t = useTranslations('Planner');
  const { item, column } = props;
  return (
    <a
      className={cellLink}
      aria-describedby={props.timeLabel}
      href={column.link({ panel: 'order', serviceId: props.serviceId, itemId: item.id })}
    >
      {item.kind === 'placeholder' &&
        (column.canEditOrder ? (
          <span className="inline-flex items-center gap-1 text-label text-primary">
            <PlusIcon aria-hidden="true" className="size-4 shrink-0" />
            {t('fill_slot')}
          </span>
        ) : (
          <Badge variant="warning">{t('placeholder')}</Badge>
        ))}
      {item.title}
      {item.key && <Badge className="rounded-sm">{item.key}</Badge>}
      {item.section !== 'during' && (
        <span className="text-caption text-subtle-foreground">{t(item.section)}</span>
      )}
    </a>
  );
}

function SongGroupLinks(props: { column: OverviewColumn; group: SongGroup; showTimes: boolean }) {
  const t = useTranslations('Planner');
  const id = useId();
  const { column, group } = props;
  const [first] = group.services;
  if (!first) {
    return null;
  }
  const label =
    group.services.length === column.services.length
      ? t('all_services')
      : group.services.map((service) => service.time).join(' · ');
  return (
    <div className="grid">
      {props.showTimes && (
        <span id={id} className="text-caption-bold text-subtle-foreground" data-numeric>
          {label}
        </span>
      )}
      {group.items.length ? (
        group.items.map((item) => (
          <SongLink
            key={item.id}
            item={item}
            serviceId={first.serviceId}
            timeLabel={props.showTimes ? id : undefined}
            column={column}
          />
        ))
      ) : (
        <Absent time={label} />
      )}
    </div>
  );
}

export function Songs(props: { column: OverviewColumn; slot: Slot }) {
  const { column, slot } = props;
  const groups = column.slots[slot];
  if (!groups.length) {
    return <Absent />;
  }
  const covered = new Set(groups.flatMap((group) => group.services));
  const missing = column.services.filter((service) => !covered.has(service));
  const rows = missing.length ? [...groups, { services: missing, items: [] }] : groups;
  const ordered =
    slot === 'additional_songs'
      ? rows
      : rows.toSorted((a, b) =>
          (a.services[0]?.time ?? '').localeCompare(b.services[0]?.time ?? ''),
        );
  return (
    <div className="grid gap-1">
      {ordered.map((group) => (
        <SongGroupLinks
          key={group.items[0]?.id ?? 'absent'}
          group={group}
          column={column}
          showTimes={rows.length > 1}
        />
      ))}
    </div>
  );
}

export function Readiness(props: { column: OverviewColumn }) {
  const t = useTranslations('Planner');
  const { column } = props;
  return (
    <ByService
      column={column}
      identity={(service) => (column.splitMusic ? service.serviceId : undefined)}
    >
      {(service, timeLabel) => {
        const { songs, missing, keyed, pinned, serviceId } = service;
        const readiness = musicReadiness(service);
        return (
          <a
            aria-describedby={timeLabel}
            className="flex min-h-target flex-wrap items-center gap-x-2 gap-y-1 rounded-sm text-caption hover:underline"
            href={column.link({
              panel: songs && !column.plan.cancelled ? 'music' : 'order',
              serviceId,
            })}
          >
            <Badge variant={readiness === 'ready' ? 'success' : 'warning'}>{t(readiness)}</Badge>
            <span>{songs ? t('key_count', { keyed, songs }) : t('no_music')}</span>
            {pinned !== undefined && songs > 0 && (
              <span>{t('chart_count', { pinned, songs })}</span>
            )}
            {missing > 0 && (
              <span className="text-warning">{t('song_gaps', { count: missing })}</span>
            )}
          </a>
        );
      }}
    </ByService>
  );
}

export function roleRows(columns: OverviewColumn[]) {
  // Index once, even when a plan has many services or several identical role names.
  const rows = new Map<string, { role: OverviewRole; byPlan: Map<string, OverviewRole[]> }>();
  for (const { plan, services } of columns) {
    if (plan.cancelled) {
      continue;
    }
    const positions = new Map<string, OverviewRole>();
    for (const service of services) {
      for (const role of service.roles ?? []) {
        positions.set(role.id, role);
      }
    }
    for (const [key, roles] of Map.groupBy(positions.values(), roleKey)) {
      const [role] = roles;
      if (role) {
        const row = rows.get(key) ?? { role, byPlan: new Map<string, OverviewRole[]>() };
        row.byPlan.set(plan.id, roles);
        rows.set(key, row);
      }
    }
  }
  return [...rows];
}

function PositionLinks(props: {
  column: OverviewColumn;
  roles: OverviewRole[];
  service: OverviewService;
}) {
  const t = useTranslations('Planner');
  const id = useId();
  const { roles, column, service } = props;
  return roles.map((role, index) => {
    const named = role.status !== 'open' && role.status !== 'revoked';
    const details = [
      role.group ?? t('ungrouped'),
      role.name,
      role.seat,
      serviceScope(role) ? service.time : t('all_services'),
      roles.length > 1 && t('item_occurrence', { current: index + 1, total: roles.length }),
    ];
    return (
      <StaffingCell
        key={role.id}
        planId={column.plan.id}
        role={role}
        details={details.filter(Boolean).join(' · ')}
      >
        <a
          className={cellLink}
          aria-describedby={`${id}-${role.id}`}
          href={column.link({ panel: 'teams', positionId: role.id, serviceId: service.serviceId })}
        >
          {named && role.volunteerName && <Initials name={role.volunteerName} compact />}
          {named && (role.volunteerName ?? t('unnamed'))}
          <ResponseBadge status={role.status} />
          <span id={`${id}-${role.id}`} hidden>
            {details.filter(Boolean).join(' · ')}
          </span>
        </a>
      </StaffingCell>
    );
  });
}

export function Positions(props: { column: OverviewColumn; roles?: OverviewRole[] }) {
  const t = useTranslations('Planner');
  const { column, roles } = props;
  const [first] = column.services;
  if (!first || !roles?.length) {
    return <Absent />;
  }
  const shared = roles.filter((role) => !serviceScope(role));
  const hasScoped = roles.length > shared.length;
  return (
    <div className="grid gap-1">
      {shared.length > 0 && hasScoped && (
        <span className="text-caption-bold text-subtle-foreground">{t('all_services')}</span>
      )}
      <PositionLinks column={column} roles={shared} service={first} />
      {hasScoped && (
        <ByService column={column} identity={(service) => service.serviceId}>
          {(service) => {
            const scoped = roles.filter(
              (role) => serviceScope(role) && appliesToService(role, service.serviceId),
            );
            return scoped.length ? (
              <PositionLinks column={column} roles={scoped} service={service} />
            ) : null;
          }}
        </ByService>
      )}
    </div>
  );
}

export function Confirmed(props: { column: OverviewColumn }) {
  const t = useTranslations('Planner');
  const { plan, link, services } = props.column;
  const { coverage } = plan;
  if (!coverage) {
    return <Absent />;
  }
  const { required, accepted } = coverage;
  const label = required ? t('confirmed', { count: accepted, total: required }) : t('no_positions');
  const split = services.some(
    (service) => service.coverage && service.coverage.required !== required,
  );
  return (
    <div className="grid gap-1" data-numeric>
      <a
        className="grid min-h-target content-center gap-1.5 rounded-sm text-label hover:underline"
        href={link({ panel: 'teams' })}
      >
        {label}
        {required > 0 && <Progress value={accepted} max={required} aria-label={label} />}
      </a>
      {split &&
        services.map(
          (service) =>
            service.coverage && (
              <a
                key={service.serviceId}
                className="flex min-h-target items-center rounded-sm text-caption text-subtle-foreground hover:underline"
                href={link({ panel: 'teams', serviceId: service.serviceId })}
              >
                {service.time} ·{' '}
                {service.coverage.required
                  ? t('coverage_count', {
                      count: service.coverage.accepted,
                      total: service.coverage.required,
                    })
                  : t('no_positions')}
              </a>
            ),
        )}
    </div>
  );
}
