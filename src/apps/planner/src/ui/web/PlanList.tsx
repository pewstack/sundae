import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { cn } from '@sundae/design-system/lib/utils';
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { PlannerActions, PlannerSnapshot, PlannerView } from '../../contracts';
import { CalendarDialog, CalendarRail } from './PlanCalendar';
import { PlanGroups } from './PlanGroups';
import type { PlanNavigation } from './usePlanNavigation';
import { useTabNavigation } from './useTabNavigation';

function PlanSearch(props: { value?: string; onSearch: (value?: string) => void }) {
  const t = useTranslations('Planner');
  return (
    <form
      aria-label={t('search')}
      className="flex min-w-0 flex-auto items-end gap-2 @xl:max-w-64"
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

export function PlanList(props: {
  snapshot: PlannerSnapshot;
  canViewDrafts: boolean;
  canCreate: boolean;
  view: PlannerView;
  scheduleLink?: string;
  onSave: PlannerActions['change'];
  navigation: PlanNavigation;
}) {
  const t = useTranslations('Planner');
  const { view, snapshot } = props;
  const tabs: PlannerView['tab'][] = props.canViewDrafts
    ? ['upcoming', 'past', 'archived']
    : ['upcoming', 'past'];
  const filtered = Boolean(view.search ?? view.serviceTypeId);
  const calendar = snapshot.calendar && {
    calendar: snapshot.calendar,
    timezone: snapshot.timezone,
    scheduleLink: props.scheduleLink,
    navigation: props.navigation,
  };

  const { filter } = props.navigation;
  const handleTab = useTabNavigation(tabs, (tab) => {
    filter({ tab });
  });
  return (
    <div className="@container/plans pt-4 pb-6 print:hidden">
      <div
        className={cn(
          'grid min-w-0 gap-4',
          calendar &&
            '@4xl/plans:grid-cols-[max(24%,15rem)_1fr] @4xl/plans:pointer-coarse:grid-cols-[max(24%,20.5rem)_1fr]',
        )}
      >
        {calendar && <CalendarRail {...calendar} />}
        <Tabs value={view.tab} className="min-w-0 gap-3" onValueChange={handleTab}>
          <div className="flex flex-wrap items-end gap-2">
            {calendar && <CalendarDialog {...calendar} />}
            <TabsList aria-label={t('plans')} className="me-auto">
              {tabs.map((tab) => (
                <TabsTrigger key={tab} name={`planner-${tab}`} value={tab}>
                  {t(tab)}
                </TabsTrigger>
              ))}
            </TabsList>
            <PlanSearch
              key={view.search}
              value={view.search}
              onSearch={(search) => {
                filter({ search });
              }}
            />
            <Field label={t('service_type')} className="w-full @md:w-44">
              <NativeSelect
                id="planner-type"
                name="type"
                value={view.serviceTypeId ?? ''}
                onChange={(event) => {
                  filter({ serviceTypeId: event.target.value || undefined });
                }}
              >
                <NativeSelectOption value="">{t('all_types')}</NativeSelectOption>
                {snapshot.types.map((type) => (
                  <NativeSelectOption key={type.id} value={type.id}>
                    {type.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <TabsContent value={view.tab}>
            {snapshot.plans.length ? (
              <PlanGroups {...props} />
            ) : (
              <Empty aria-live="polite">
                <CalendarDaysIcon aria-hidden="true" />
                <h2 className="text-heading-3 text-heading">
                  {filtered ? t('no_results') : t(`empty_${view.tab}`)}
                </h2>
                {filtered && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      filter({ serviceTypeId: undefined, search: undefined });
                    }}
                  >
                    {t('clear_filters')}
                  </Button>
                )}
              </Empty>
            )}
          </TabsContent>
          {(view.page > 0 || snapshot.hasNext) && (
            <Pagination
              view={view}
              hasNext={snapshot.hasNext}
              onPage={(page) => {
                filter({ page });
              }}
            />
          )}
        </Tabs>
      </div>
    </div>
  );
}
