'use client';

import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { useAppNavigation } from '@sundae/libs/navigation';
import { CalendarDaysIcon, CalendarPlusIcon, ChevronRightIcon, ListIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { ChangePlan, PlannerView, ServicesSnapshot } from '../../contracts';
import { Pages } from './Pagination';
import { PlanCalendarView } from './PlanCalendar';
import { PlanDetail } from './PlanDetail';
import { PlanDialog } from './PlanDialog';
import { servicePath } from './ServicePath';

function Filters(props: {
  snapshot: ServicesSnapshot;
  navigate: (view: Partial<PlannerView>) => void;
}) {
  const t = useTranslations('Planner');
  const { view, types, canViewArchives } = props.snapshot;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border py-3">
      <div className="me-auto flex gap-1">
        {(['agenda', 'calendar'] as const).map((layout) => {
          const Icon = layout === 'agenda' ? ListIcon : CalendarDaysIcon;
          return (
            <Button
              key={layout}
              variant={layout === view.layout ? 'secondary' : 'ghost'}
              aria-pressed={layout === view.layout}
              onClick={() => {
                props.navigate({ layout });
              }}
            >
              <Icon aria-hidden="true" />
              {t(layout)}
            </Button>
          );
        })}
      </div>
      <NativeSelect
        aria-label={t('plan_range')}
        value={view.tab}
        onChange={(event) => {
          const tab = event.target.value;
          if (tab === 'upcoming' || tab === 'past' || tab === 'archived') {
            props.navigate({ tab });
          }
        }}
      >
        <NativeSelectOption value="upcoming">{t('upcoming')}</NativeSelectOption>
        <NativeSelectOption value="past">{t('past')}</NativeSelectOption>
        {canViewArchives && (
          <NativeSelectOption value="archived">{t('archived')}</NativeSelectOption>
        )}
      </NativeSelect>
      <NativeSelect
        aria-label={t('service_type')}
        value={view.serviceTypeId ?? ''}
        onChange={(event) => {
          props.navigate({ serviceTypeId: event.target.value || undefined });
        }}
      >
        <NativeSelectOption value="">{t('all_types')}</NativeSelectOption>
        {types.map((type) => (
          <NativeSelectOption key={type.id} value={type.id}>
            {type.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

function Agenda(props: { snapshot: ServicesSnapshot }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { pathname, Link, router } = useAppNavigation();
  const { view, plans, hasNext } = props.snapshot;
  return (
    <>
      {!plans.length && (
        <Empty className="mx-auto max-w-sm py-12">
          <CalendarPlusIcon aria-hidden="true" />
          <h2 className="text-heading-3">{t(`empty_${view.tab}`)}</h2>
          <p>{t('no_plans_hint')}</p>
        </Empty>
      )}
      <ul className="divide-y divide-border">
        {plans.map((plan) => (
          <li key={plan.id}>
            <Link
              href={servicePath(pathname, { ...view, plan: plan.id })}
              className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 rounded-sm py-4 hover:bg-accent @xl:grid-cols-[12rem_1fr_auto]"
            >
              <div className="grid gap-1">
                <time className="text-body-sm font-semibold" dateTime={plan.date}>
                  {format.dateTime(new Date(plan.date), {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    timeZone: 'UTC',
                  })}
                </time>
                <span className="text-caption text-subtle-foreground" data-numeric>
                  {plan.starts.join(' · ')}
                </span>
              </div>
              <div className="col-start-1 min-w-0 wrap-anywhere @xl:col-start-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-heading-3 group-hover:underline">
                    {plan.title || plan.serviceName}
                  </h2>
                  {plan.cancelled && <Badge variant="destructive">{t('cancelled')}</Badge>}
                </div>
                <p className="text-body-sm text-subtle-foreground">
                  {[
                    plan.title && plan.serviceName,
                    plan.series,
                    plan.venue,
                    plan.timezone.replaceAll('_', ' '),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <ChevronRightIcon
                aria-hidden="true"
                className="col-start-2 row-start-1 size-4 text-subtle-foreground @xl:col-start-3"
              />
            </Link>
          </li>
        ))}
      </ul>
      <Pages
        page={view.page - 1}
        hasNext={hasNext}
        onPage={(page) => {
          router.push(servicePath(pathname, { ...view, page: page + 1 }));
        }}
      />
    </>
  );
}

export function Services(props: {
  churchName: string;
  snapshot: ServicesSnapshot;
  onChange: ChangePlan;
}) {
  const t = useTranslations('Planner');
  const { pathname, Link, router } = useAppNavigation();
  const { view, selected, calendar, timezone, types, canCreate } = props.snapshot;
  if (selected) {
    return <PlanDetail snapshot={props.snapshot} selected={selected} onChange={props.onChange} />;
  }
  function navigate(changes: Partial<PlannerView>) {
    router.push(servicePath(pathname, { ...view, ...changes, page: 1 }));
  }
  return (
    <section className="@container pb-8" data-private="">
      <WorkspacePageHeader
        heading={t('services')}
        metadata={props.churchName}
        actions={
          canCreate &&
          types.length > 0 && <PlanDialog snapshot={props.snapshot} onChange={props.onChange} />
        }
      />
      {canCreate && !types.length ? (
        <Empty className="mx-auto max-w-sm py-12">
          <CalendarPlusIcon aria-hidden="true" />
          <h2 className="text-heading-3">{t('no_types')}</h2>
          <p>{t('first_type')}</p>
          <Button asChild>
            <Link href={`${pathname}/service-types`}>{t('service_types')}</Link>
          </Button>
        </Empty>
      ) : (
        <>
          <Filters snapshot={props.snapshot} navigate={navigate} />
          {calendar ? (
            <PlanCalendarView
              calendar={calendar}
              timezone={timezone}
              view={view}
              selectDay={(day) => {
                navigate({ day });
              }}
            />
          ) : (
            <Agenda snapshot={props.snapshot} />
          )}
        </>
      )}
    </section>
  );
}
