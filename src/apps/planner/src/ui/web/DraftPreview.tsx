import { Alert } from '@sundae/design-system/components/alert';
import { CalendarIcon, CircleCheckIcon, ListIcon, UsersIcon } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { DraftOptions, PlanEdit } from '../../contracts';
import { chronological, dateAtOffset } from '../../Schedule';
import { SeriesArt } from './SeriesArt';

function PreviewRow(props: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  const Icon = props.icon;
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-2 py-2">
      <dt className="flex items-center gap-2 font-semibold @xs:gap-3">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {props.label}
      </dt>
      <dd data-numeric>{props.children}</dd>
    </div>
  );
}

export function DraftPreview(props: {
  plan: PlanEdit;
  preview: Exclude<DraftOptions['preview'], string>;
  multiple: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, preview } = props;
  const times = chronological(plan.times);
  const services = times.filter((slot) => slot.kind === 'service');
  const calls = times.filter((slot) => slot.kind !== 'service');

  function dated(slot: PlanEdit['times'][number]) {
    const date = dateAtOffset(plan.date, slot.dayOffset);
    return [
      date &&
        format.dateTime(new Date(date), {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        }),
      slot.time,
      props.multiple && slot.dayOffset !== 0 && t('days_offset', { days: slot.dayOffset }),
    ]
      .filter(Boolean)
      .join(' · ');
  }

  return (
    <aside
      className="@container grid min-w-0 gap-4 rounded-lg bg-accent p-4 @2xl/draft:sticky @2xl/draft:top-3 @4xl/draft:p-5"
      aria-label={t('draft_preview')}
    >
      <SeriesArt series={plan.series} fallback className="aspect-[3.6/1] w-full rounded-md" />
      <div aria-live="polite" className="grid min-w-0 gap-3">
        <div className="grid gap-1">
          <h2 className="text-heading-2 text-heading">
            {plan.date && (
              <time dateTime={plan.date}>
                {format.dateTime(new Date(plan.date), {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  timeZone: 'UTC',
                })}
              </time>
            )}
          </h2>
          {plan.title.trim() && <p className="text-heading-4">{plan.title}</p>}
          <p>
            {[plan.venue.trim(), plan.timezone.replaceAll('_', ' ')].filter(Boolean).join(' · ')}
          </p>
        </div>
        <dl className="divide-y divide-border border-y border-border">
          {calls.map((slot) => (
            <PreviewRow key={slot.id} icon={CalendarIcon} label={t(slot.kind)}>
              {[slot.label, dated(slot)].filter(Boolean).join(' · ')}
            </PreviewRow>
          ))}
          <PreviewRow icon={UsersIcon} label={t('services')}>
            {format.list(services.map((slot) => (slot.dayOffset ? dated(slot) : slot.time)))}
          </PreviewRow>
          <PreviewRow icon={ListIcon} label={t('preview_order')}>
            {t('item_count', { count: preview.items })}
          </PreviewRow>
          {preview.positions !== undefined && (
            <PreviewRow icon={UsersIcon} label={t('preview_team')}>
              {t('unassigned_count', { count: preview.positions })}
            </PreviewRow>
          )}
        </dl>
      </div>
      {preview.manual > 0 && (
        <Alert variant="warning">{t('manual_count', { count: preview.manual })}</Alert>
      )}
      <p className="flex items-center gap-2">
        <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
        {t('no_invitations')}
      </p>
      {props.children}
    </aside>
  );
}
