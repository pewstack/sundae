import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { useTranslations } from 'use-intl';
import type { ServiceType } from '../../contracts';
import { useTabNavigation } from './useTabNavigation';

const views = ['agenda', 'calendar', 'overview'] as const;
type View = (typeof views)[number];

export function ServicesTabs(props: {
  view: View;
  onView: (view: View) => void;
  types: ServiceType[];
  serviceTypeId?: string;
  onType: (serviceTypeId?: string) => void;
  range?: React.ReactNode;
  grouping?: React.ReactNode;
  search?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations('Planner');
  const handleView = useTabNavigation(views, props.onView);
  return (
    <Tabs
      className="@container/services min-w-0 gap-0"
      value={props.view}
      onValueChange={handleView}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border pb-2 @4xl/services:py-2">
        <TabsList aria-label={t('services')} className="px-1 @lg/services:gap-x-8">
          {views.map((view) => (
            <TabsTrigger
              key={view}
              name={`services-${view}`}
              value={view}
              className="text-body-sm @4xl/services:text-sm"
            >
              {t(view)}
            </TabsTrigger>
          ))}
        </TabsList>
        {props.types.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 @max-4xl/services:w-full @4xl/services:flex-1 @4xl/services:gap-3 @4xl/services:border-s @4xl/services:border-border @4xl/services:ps-5">
            {props.range}
            <div className="min-w-0 flex-1 @4xl/services:max-w-60">
              <NativeSelect
                id="planner-type"
                aria-label={t('service_type')}
                name="type"
                value={props.serviceTypeId ?? ''}
                onChange={(event) => {
                  props.onType(event.target.value || undefined);
                }}
              >
                <NativeSelectOption value="">{t('all_types')}</NativeSelectOption>
                {props.types.map((type) => (
                  <NativeSelectOption key={type.id} value={type.id}>
                    {type.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            {props.grouping}
            {props.search}
          </div>
        )}
      </div>
      <TabsContent value={props.view}>{props.children}</TabsContent>
    </Tabs>
  );
}
