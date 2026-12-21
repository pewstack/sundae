import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { cn } from '@sundae/design-system/lib/utils';
import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { PlannerSnapshot, PlannerView } from '../../contracts';

export function PlanList(props: {
  snapshot: PlannerSnapshot;
  canEdit: boolean;
  view: PlannerView;
  onNavigate: (view: PlannerView) => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { view, snapshot } = props;
  const tabs: PlannerView['tab'][] = props.canEdit
    ? ['upcoming', 'past', 'archived']
    : ['upcoming', 'past'];
  const types = new Map(snapshot.types.map((type) => [type.id, type.name]));
  return (
    <div
      className={cn(
        'grid min-w-0 gap-2 pt-2 print:hidden! @2xl:border-e @2xl:border-border @2xl:pe-4',
        view.plan && 'hidden @2xl:grid',
      )}
    >
      <Field label={t('service_type')}>
        <NativeSelect
          id="planner-type"
          name="type"
          value={view.serviceTypeId ?? ''}
          onChange={(event) => {
            props.onNavigate({
              tab: view.tab,
              published: view.published,
              serviceTypeId: event.target.value || undefined,
              page: 0,
            });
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
      <Tabs
        value={view.tab}
        className="gap-1"
        onValueChange={(value) => {
          const tab = tabs.find((item) => item === value);
          if (tab) {
            props.onNavigate({
              tab,
              published: view.published,
              serviceTypeId: view.serviceTypeId,
              page: 0,
            });
          }
        }}
      >
        <TabsList aria-label={t('plans')}>
          {tabs.map((tab) => (
            <TabsTrigger key={tab} name={`planner-${tab}`} value={tab}>
              {t(tab)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={view.tab}>
          {snapshot.plans.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {snapshot.plans.map((item) => {
                const date = new Date(item.date);
                const name = item.serviceName ?? types.get(item.serviceTypeId);
                return (
                  <li key={item.id}>
                    <Button
                      id={`plan-${item.id}`}
                      variant="ghost"
                      className="w-full justify-start gap-3 px-2 py-2 text-start aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                      aria-pressed={snapshot.active?.id === item.id}
                      onClick={() => {
                        props.onNavigate({ ...view, plan: item.id, serviceId: undefined });
                      }}
                    >
                      <time
                        className="grid min-w-12 justify-items-center text-primary"
                        dateTime={item.date}
                      >
                        <span className="text-caption-bold">
                          {format.dateTime(date, { month: 'short', timeZone: 'UTC' })}
                        </span>
                        <span className="text-heading-2" data-numeric>
                          {format.dateTime(date, { day: 'numeric', timeZone: 'UTC' })}
                        </span>
                        <span className="text-caption font-normal">
                          {format.dateTime(date, { year: 'numeric', timeZone: 'UTC' })}
                        </span>
                      </time>
                      <span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
                        <span className="line-clamp-2 text-heading-4 text-foreground">
                          {item.title || name}
                        </span>
                        <span className="line-clamp-2 text-caption font-normal">
                          {[item.title && name, item.theme].filter(Boolean).join(' · ')}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5 text-body-sm font-normal">
                          <span data-numeric>{item.services.join(' · ')}</span>
                          {item.cancelled && <Badge variant="destructive">{t('cancelled')}</Badge>}
                        </span>
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>
              <CalendarDaysIcon aria-hidden="true" />
              <h2 className="text-heading-3 text-heading">{t(`empty_${view.tab}`)}</h2>
            </Empty>
          )}
        </TabsContent>
      </Tabs>
      {(view.page > 0 || snapshot.hasNext) && (
        <div className="flex items-center justify-between">
          <Button
            id="planner-previous"
            size="icon"
            variant="ghost"
            aria-label={t('previous')}
            disabled={!view.page}
            onClick={() => {
              props.onNavigate({ ...view, plan: undefined, page: view.page - 1 });
            }}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <output>{t('page', { page: view.page + 1 })}</output>
          <Button
            id="planner-next"
            size="icon"
            variant="ghost"
            aria-label={t('next')}
            disabled={!snapshot.hasNext}
            onClick={() => {
              props.onNavigate({ ...view, plan: undefined, page: view.page + 1 });
            }}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
