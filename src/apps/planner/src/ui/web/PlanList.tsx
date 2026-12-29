import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { cn } from '@sundae/design-system/lib/utils';
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { servicesLayout } from '../../contracts';
import type { OverviewView, PlannerActions, PlannerSnapshot, PlannerView } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { CalendarDialog, CalendarRail } from './PlanCalendar';
import { PlanGroups } from './PlanGroups';
import { ServiceAgenda } from './ServiceAgenda';
import { ServicesTabs } from './ServicesTabs';
import { ServiceTypes } from './ServiceTypes';
import type { PlanNavigation } from './usePlanNavigation';

function PlanSearch(props: { value?: string; onSearch: (value?: string) => void }) {
  const t = useTranslations('Planner');
  return (
    <form
      aria-label={t('search')}
      className="ms-auto flex max-w-sm items-end gap-2 pb-3"
      onSubmit={(event) => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get('search');
        if (typeof value === 'string') {
          props.onSearch(value.trim() || undefined);
        }
      }}
    >
      <Field label={t('search_plans')} className="flex-1">
        <Input
          id="planner-search"
          type="search"
          name="search"
          maxLength={160}
          defaultValue={props.value}
        />
      </Field>
      <Button type="submit" variant="outline" size="icon" aria-label={t('search')}>
        <SearchIcon aria-hidden="true" />
      </Button>
      {props.value && (
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('clear_search')}
          onClick={() => {
            props.onSearch();
          }}
        >
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </form>
  );
}

function Pagination(props: {
  view: PlannerView;
  hasNext: boolean;
  onPage: (page: number) => void;
}) {
  const t = useTranslations('Planner');
  const { page } = props.view;
  return (
    <div className="flex items-center justify-between">
      <Button
        id="planner-previous"
        size="icon"
        variant="ghost"
        aria-label={t('previous')}
        disabled={!page}
        onClick={() => {
          props.onPage(page - 1);
        }}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </Button>
      <output>{t('page', { page: page + 1 })}</output>
      <Button
        id="planner-next"
        size="icon"
        variant="ghost"
        aria-label={t('next')}
        disabled={!props.hasNext}
        onClick={() => {
          props.onPage(page + 1);
        }}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

type ListProps = {
  snapshot: PlannerSnapshot;
  rights: PlannerRights;
  view: PlannerView;
  scheduleLink?: string;
  onOverview?: (view?: OverviewView) => void;
  onSave: PlannerActions['change'];
  navigation: PlanNavigation;
};

function PlanResults(props: ListProps) {
  const t = useTranslations('Planner');
  const { snapshot, navigation, view } = props;
  if (!snapshot.types.length) {
    if (props.rights.canManageTypes) {
      return <ServiceTypes types={snapshot.types} canEdit onSave={props.onSave} />;
    }
    return (
      <Empty className="py-12">
        <CalendarDaysIcon aria-hidden="true" />
        <h2 className="text-heading-3 text-heading">{t('no_plans')}</h2>
        <p>{t('no_plans_hint')}</p>
      </Empty>
    );
  }
  if (snapshot.plans.length) {
    return servicesLayout(view) === 'calendar' ? (
      <PlanGroups {...props} />
    ) : (
      <ServiceAgenda {...props} />
    );
  }
  const filtered = Boolean(view.search ?? view.serviceTypeId);
  return (
    <Empty aria-live="polite">
      <CalendarDaysIcon aria-hidden="true" />
      <h2 className="text-heading-3 text-heading">
        {filtered ? t('no_results') : t(`empty_${view.tab}`)}
      </h2>
      {filtered && (
        <Button
          variant="outline"
          onClick={() => {
            navigation.filter({ serviceTypeId: undefined, search: undefined });
          }}
        >
          {t('clear_filters')}
        </Button>
      )}
    </Empty>
  );
}

export function PlanList(props: ListProps) {
  const t = useTranslations('Planner');
  const { view, snapshot, navigation } = props;
  const layout = servicesLayout(view);
  const tabs: PlannerView['tab'][] = props.rights.canViewArchives
    ? ['upcoming', 'past', 'archived']
    : ['upcoming', 'past'];
  const calendar = layout === 'calendar' &&
    snapshot.calendar && {
      calendar: snapshot.calendar,
      timezone: snapshot.timezone,
      scheduleLink: props.scheduleLink,
      navigation,
    };
  const { filter } = navigation;
  const [search, setSearch] = useState(false);
  const expanded = search || Boolean(view.search) || layout === 'calendar';
  return (
    <div className="@container/plans pb-6 print:hidden">
      <ServicesTabs
        view={layout}
        onView={(next) => {
          if (next === 'overview') {
            props.onOverview?.({ serviceTypeId: view.serviceTypeId });
          } else {
            filter({ layout: next, page: view.page });
          }
        }}
        types={snapshot.types}
        serviceTypeId={view.serviceTypeId}
        onType={(serviceTypeId) => {
          filter({ serviceTypeId });
        }}
        range={
          <div className="w-40 @max-md/plans:w-full">
            <NativeSelect
              id="planner-range"
              aria-label={t('plan_range')}
              value={view.tab}
              onChange={(event) => {
                const tab = tabs.find((entry) => entry === event.target.value);
                if (tab) {
                  filter({ tab, sort: undefined });
                }
              }}
            >
              {tabs.map((tab) => (
                <NativeSelectOption key={tab} value={tab}>
                  {t(tab)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        }
        grouping={
          layout === 'agenda' && (
            <div className="@max-xl/plans:order-last @max-xl/plans:w-full">
              <NativeSelect
                id="planner-group-by"
                aria-label={t('group_by')}
                value={view.groupBy ?? ''}
                onChange={(event) => {
                  filter({
                    groupBy: event.target.value === 'serviceType' ? 'serviceType' : undefined,
                    page: view.page,
                  });
                }}
              >
                <NativeSelectOption value="">{t('single_list')}</NativeSelectOption>
                <NativeSelectOption value="serviceType">
                  {t('group_service_type')}
                </NativeSelectOption>
              </NativeSelect>
            </div>
          )
        }
        search={
          layout === 'agenda' &&
          !view.search && (
            <Button
              size="icon"
              variant="outline"
              className="ms-auto"
              aria-expanded={expanded}
              id="planner-search-toggle"
              aria-label={t(expanded ? 'close' : 'search')}
              title={t(expanded ? 'close' : 'search')}
              onClick={() => {
                setSearch(!search);
                if (!search) {
                  requestAnimationFrame(() => {
                    document.querySelector<HTMLElement>('#planner-search')?.focus();
                  });
                }
              }}
            >
              {expanded ? <XIcon aria-hidden="true" /> : <SearchIcon aria-hidden="true" />}
            </Button>
          )
        }
      >
        <div
          className={cn(
            'grid min-w-0 grid-cols-1 gap-4 pt-4',
            calendar &&
              '@4xl/plans:grid-cols-[max(24%,15rem)_1fr] @4xl/plans:pointer-coarse:grid-cols-[max(24%,20.5rem)_1fr]',
          )}
        >
          {calendar && <CalendarRail {...calendar} />}
          <div className="min-w-0 space-y-3">
            {calendar && <CalendarDialog {...calendar} />}
            {expanded && snapshot.types.length > 0 && (
              <PlanSearch
                key={view.search}
                value={view.search}
                onSearch={(value) => {
                  filter({ search: value });
                }}
              />
            )}
            <PlanResults {...props} />
            {(view.page > 0 || snapshot.hasNext) && (
              <Pagination
                view={view}
                hasNext={snapshot.hasNext}
                onPage={(page) => {
                  filter({ page });
                }}
              />
            )}
          </div>
        </div>
      </ServicesTabs>
    </div>
  );
}
