import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Timeline, TimelineItem } from '@sundae/design-system/components/timeline';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { useAppNavigation } from '@sundae/libs/navigation';
import { ArrowLeftIcon, LinkIcon, MapPinIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { ChangePlan, ServicePlan, ServicesSnapshot } from '../../contracts';
import { dateAtOffset, slotMinutes } from '../../Schedule';
import { PlanDialog } from './PlanDialog';
import { servicePath } from './ServicePath';

function CopyLink(props: { id: string }) {
  const t = useTranslations('Planner');
  const [message, setMessage] = useState<'copied' | 'copy_failed'>();
  async function copy() {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({ plan: props.id }).toString();
    url.hash = '';
    try {
      await navigator.clipboard.writeText(url.href);
      setMessage('copied');
    } catch {
      setMessage('copy_failed');
    }
  }
  return (
    <>
      <Button variant="outline" onClick={copy}>
        <LinkIcon aria-hidden="true" />
        {t('copy_link')}
      </Button>
      {message && <output className="text-body-sm">{t(message)}</output>}
    </>
  );
}

function PlanSchedule(props: { plan: ServicePlan }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const plan = props.plan.details;
  return (
    <section className="grid content-start gap-3">
      <h2 className="text-heading-2">{t('schedule')}</h2>
      <div className="flex flex-wrap gap-3 text-body-sm text-subtle-foreground">
        {plan.venue && (
          <span className="inline-flex items-center gap-1">
            <MapPinIcon className="size-4" aria-hidden="true" />
            {plan.venue}
          </span>
        )}
        <span>{plan.timezone.replaceAll('_', ' ')}</span>
      </div>
      <Timeline className="ms-1">
        {plan.times.map((slot) => {
          const date = dateAtOffset(plan.date, slot.dayOffset ?? 0);
          return (
            <TimelineItem className="py-2" key={slot.id} highlighted={slot.kind === 'service'}>
              <time data-numeric dateTime={`${date}T${slot.time}`}>
                {date !== plan.date &&
                  format.dateTime(new Date(date), { dateStyle: 'medium', timeZone: 'UTC' })}{' '}
                {slot.time}
              </time>
              <span className="font-semibold">
                {[t(slot.kind), slot.label].filter(Boolean).join(' · ')}
              </span>
              <span className="ms-auto shrink-0 text-subtle-foreground">
                {t('minutes', { count: slotMinutes(slot) })}
              </span>
            </TimelineItem>
          );
        })}
      </Timeline>
    </section>
  );
}

export function PlanDetail(props: {
  snapshot: ServicesSnapshot;
  selected: ServicePlan;
  onChange: ChangePlan;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { pathname, Link, router } = useAppNavigation();
  const { view, canEdit, canArchive } = props.snapshot;
  const { details, serviceName, archived, cancelled } = props.selected;

  // Synchronize an open link with saves in other tabs without disturbing an editor.
  useEffect(() => {
    function refresh() {
      if (!document.hidden && !document.querySelector('[role="dialog"]')) {
        router.refresh();
      }
    }
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);

  return (
    <section className="@container pb-8 wrap-anywhere" data-private="">
      <Button variant="link" className="mt-2 px-0" asChild>
        <Link href={servicePath(pathname, { ...view, plan: undefined })}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('back')}
        </Link>
      </Button>
      <WorkspacePageHeader
        heading={details.title || serviceName}
        badge={
          <>
            {archived && <Badge>{t('archived')}</Badge>}
            {cancelled && <Badge variant="destructive">{t('cancelled')}</Badge>}
          </>
        }
        metadata={details.title && serviceName}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CopyLink key={details.id} id={details.id} />
            {canArchive && (
              <PlanDialog archive snapshot={props.snapshot} onChange={props.onChange} />
            )}
            {canEdit && !archived && (
              <PlanDialog snapshot={props.snapshot} onChange={props.onChange} />
            )}
          </div>
        }
      />
      <p className="pt-4 text-heading-3">
        <time dateTime={details.date}>
          {format.dateTime(new Date(details.date), { dateStyle: 'full', timeZone: 'UTC' })}
        </time>
      </p>
      <div className="grid gap-6 py-5 @2xl:grid-cols-2">
        <PlanSchedule plan={props.selected} />
        <dl className="grid content-start gap-3">
          {(
            ['theme', 'series', 'season', 'speaker', 'worshipLeader', 'scripture', 'notes'] as const
          ).map(
            (field) =>
              details[field] && (
                <div key={field}>
                  <dt className="text-caption-bold text-subtle-foreground">{t(field)}</dt>
                  <dd className="whitespace-pre-wrap">{details[field]}</dd>
                </div>
              ),
          )}
        </dl>
      </div>
    </section>
  );
}
