import { Button } from '@sundae/design-system/components/button';
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { cn } from '@sundae/design-system/lib/utils';
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, MoonIcon, SunIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { planDateOrder } from '../../contracts';
import type { PlannerSnapshot, PlannerView, PlanSummary, ServiceType } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { AgendaRow } from './AgendaRow';
import { NewPlan } from './NewPlan';
import type { PlanNavigation } from './usePlanNavigation';

type AgendaProps = {
  snapshot: PlannerSnapshot;
  view: PlannerView;
  rights: PlannerRights;
  navigation: PlanNavigation;
};

function Columns(
  props: Pick<AgendaProps, 'view' | 'navigation'> & {
    staffing: boolean;
  },
) {
  const t = useTranslations('Planner');
  const ascending = planDateOrder(props.view) === 'asc';
  const Arrow = ascending ? ArrowUpIcon : ArrowDownIcon;
  return (
    <TableHeader className={cn('@max-2xl/plans:block', props.view.groupBy && 'border-0')}>
      <TableRow className="@max-2xl/plans:flex [&>th]:text-subtle-foreground @5xl/plans:[&>th]:text-sm">
        <TableHead className="w-control p-0 @max-2xl/plans:hidden">
          <span className="sr-only">{t('plan_details')}</span>
        </TableHead>
        <TableHead
          className="py-1 @2xl/plans:w-[19%]"
          aria-sort={ascending ? 'ascending' : 'descending'}
        >
          <Button
            id="planner-date-sort"
            variant="ghost"
            className="-ms-2 gap-1 px-2 text-[length:inherit] focus-visible:-outline-offset-2"
            onClick={() => {
              props.navigation.filter({ sort: ascending ? 'desc' : 'asc' });
            }}
          >
            {t('date')}
            <Arrow aria-hidden="true" />
          </Button>
        </TableHead>
        <TableHead className="w-[8%] wrap-anywhere @max-2xl/plans:hidden">
          {t('time_column')}
        </TableHead>
        <TableHead className="@max-2xl/plans:hidden">{t('plan_column')}</TableHead>
        <TableHead className="w-[13%] @max-2xl/plans:hidden">{t('venue')}</TableHead>
        {props.staffing && (
          <TableHead className="w-[18%] @max-2xl/plans:hidden">{t('team')}</TableHead>
        )}
        <TableHead className="w-control p-0 @max-2xl/plans:hidden">
          <span className="sr-only">{t('plan_actions')}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function GroupHeader(props: {
  id: string;
  type?: ServiceType;
  name: string;
  plans: PlanSummary[];
  day?: string;
  canCreate: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations('Planner');
  const { type } = props;
  const time = type?.time ?? props.plans[0]?.services[0] ?? '';
  const evening = time >= '17:00' || time < '06:00';
  const Icon = evening ? MoonIcon : SunIcon;
  return (
    <div
      data-palette={evening ? 'violet' : undefined}
      className="flex items-center rounded-md bg-accent px-1 @4xl/plans:py-1"
    >
      <h2 className="min-w-0 flex-1">
        <Button
          variant="ghost"
          id={`${props.id}-label`}
          className="w-full justify-start gap-2 px-2 text-start text-heading-3 text-heading hover:bg-black/5 @4xl/plans:gap-3 @4xl/plans:text-heading-2"
          aria-expanded={props.expanded}
          aria-controls={props.id}
          onClick={props.onToggle}
        >
          <ChevronDownIcon
            aria-hidden="true"
            className={props.expanded ? undefined : '-rotate-90'}
          />
          <Icon aria-hidden="true" className="size-4 text-primary @4xl/plans:size-5" />
          <span className="wrap-anywhere">{props.name}</span>
          <span className="shrink-0 text-body-sm font-normal text-subtle-foreground @4xl/plans:text-sm">
            {t('plan_count', { count: props.plans.length })}
          </span>
        </Button>
      </h2>
      {props.canCreate && type && <NewPlan compact initial={type} day={props.day} />}
    </div>
  );
}

function AgendaGroup(
  props: AgendaProps & {
    typeId?: string;
    plans: PlanSummary[];
    staffing: boolean;
    first: boolean;
  },
) {
  const t = useTranslations('Planner');
  const { plans, typeId, snapshot, view, navigation, staffing } = props;
  const type = snapshot.types.find((item) => item.id === typeId);
  const group = `agenda-${typeId ?? 'all'}`;
  const expanded = !typeId || !navigation.collapsed.includes(group);
  const columns = staffing ? 7 : 6;
  return (
    <>
      {typeId && (
        <TableBody className="@max-2xl/plans:block">
          <tr className="@max-2xl/plans:block">
            <TableHead
              colSpan={columns}
              className={cn('p-0 @max-2xl/plans:block', !props.first && 'pt-5')}
              scope="rowgroup"
            >
              <GroupHeader
                id={group}
                type={type}
                name={type?.name ?? plans[0]?.serviceName ?? t('service_type')}
                day={view.day}
                plans={plans}
                canCreate={props.rights.canCreate}
                expanded={expanded}
                onToggle={() => {
                  navigation.toggle(group);
                }}
              />
            </TableHead>
          </tr>
        </TableBody>
      )}
      <TableBody
        id={group}
        aria-labelledby={typeId ? `${group}-label` : undefined}
        hidden={!expanded}
        className={cn('border-b border-border', expanded && '@max-2xl/plans:block')}
      >
        {plans.map((plan) => {
          const service =
            plan.serviceName ??
            (type ?? snapshot.types.find((item) => item.id === plan.serviceTypeId))?.name ??
            t('service_type');
          return (
            <AgendaRow
              key={plan.id}
              plan={plan}
              service={service}
              showService={service !== type?.name}
              timezone={snapshot.timezone}
              rights={props.rights}
              staffing={staffing}
              archived={view.tab === 'archived'}
              columns={columns}
              open={(target) => {
                navigation.open({ plan: plan.id, page: view.page, ...target });
              }}
            />
          );
        })}
      </TableBody>
    </>
  );
}

export function ServiceAgenda(props: AgendaProps) {
  const t = useTranslations('Planner');
  const { snapshot, view } = props;
  const staffing = props.rights.canViewTeam && snapshot.plans.some((plan) => plan.coverage);
  const groups = Map.groupBy(snapshot.plans, (plan) => view.groupBy && plan.serviceTypeId);
  return (
    <Table
      aria-label={t('agenda')}
      className="table-fixed @max-2xl/plans:block @5xl/plans:text-sm @2xl/plans:@max-4xl/plans:[&_:is(td,th):not(:first-child,:last-child)]:px-1"
    >
      <Columns view={view} navigation={props.navigation} staffing={staffing} />
      {Array.from(groups, ([typeId, plans], index) => (
        <AgendaGroup
          {...props}
          key={typeId ?? 'all'}
          typeId={typeId}
          plans={plans}
          first={index === 0}
          staffing={staffing}
        />
      ))}
    </Table>
  );
}
