import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Label } from '@sundae/design-system/components/label';
import { useId } from 'react';
import { useTranslations } from 'use-intl';
import type { OrderItem, PlanTime } from '../../contracts';
import { includesService } from '../../Order';
import { slotClock } from '../../Schedule';

export function ServiceChoices(props: {
  services: PlanTime[];
  item: Pick<OrderItem, 'serviceIds'>;
  invalid?: boolean;
  onChange: (ids: string[] | null) => void;
}) {
  const t = useTranslations('Planner');
  const { item, services } = props;
  const error = useId();
  const ids = services.map((service) => service.id);
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-x-4">
      <legend className="text-label">{t('include_at')}</legend>
      <Label className="w-full cursor-pointer text-body-sm">
        <Checkbox
          checked={item.serviceIds === null}
          aria-invalid={props.invalid}
          aria-describedby={props.invalid ? error : undefined}
          onCheckedChange={(checked) => {
            props.onChange(checked ? null : ids);
          }}
        />
        {t('all_future')}
      </Label>
      {services.map((service) => (
        <Label key={service.id} className="min-w-0 cursor-pointer gap-2 text-body-sm">
          <Checkbox
            checked={includesService(item, service.id)}
            onCheckedChange={(checked) => {
              const selected = ids.filter((id) => id !== service.id && includesService(item, id));
              if (checked) {
                selected.push(service.id);
              }
              props.onChange(selected);
            }}
          />
          {slotClock(service)}
          {service.label && ` · ${service.label}`}
        </Label>
      ))}
      {props.invalid && (
        <span id={error} role="alert" className="w-full text-caption text-destructive">
          {t('select_service')}
        </span>
      )}
    </fieldset>
  );
}
