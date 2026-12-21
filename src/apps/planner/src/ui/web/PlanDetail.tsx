import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Timeline, TimelineItem } from '@sundae/design-system/components/timeline';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  BanIcon,
  ClipboardPlusIcon,
  CopyIcon,
  MapPinIcon,
  PencilIcon,
  Undo2Icon,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { MusicActions, Plan, PlannerActions, ServiceType } from '../../contracts';
import { dateAtOffset } from '../../Schedule';
import { ChangeDialog } from './ChangeDialog';
import { ImportCollection } from './MusicDialog';
import { OrderEditor } from './OrderEditor';
import { OrderView } from './OrderView';

function PlanTools(props: { plan: Plan; types: ServiceType[]; onSave: PlannerActions['change'] }) {
  const t = useTranslations('Planner');
  const { archived, cancelled, order: _order, starts: _starts, ...plan } = props.plan;
  const target = { id: plan.id, version: plan.version };
  const archive = t(archived ? 'restore' : 'archive');
  const cancel = t(cancelled ? 'reinstate' : 'cancel');
  return (
    <div className="flex flex-wrap gap-2">
      {!archived && (
        <ChangeDialog
          title={t('edit_plan')}
          hint={t('plan_hint')}
          submit={t('save_plan')}
          types={props.types}
          create={() => ({ type: 'plan', plan })}
          onSave={props.onSave}
        >
          <Button variant="outline">
            <PencilIcon aria-hidden="true" />
            {t('edit_plan')}
          </Button>
        </ChangeDialog>
      )}
      <ChangeDialog
        title={t('copy')}
        hint={t('copy_hint')}
        sourceDate={plan.date}
        create={() => ({
          type: 'copy',
          ...target,
          date: dateAtOffset(plan.date, 7),
          newId: crypto.randomUUID(),
        })}
        onSave={props.onSave}
      >
        <Button variant="outline">
          <CopyIcon aria-hidden="true" />
          {t('copy')}
        </Button>
      </ChangeDialog>
      <ChangeDialog
        title={t('save_template')}
        hint={t('template_hint')}
        create={() => ({ type: 'saveTemplate', ...target, name: '' })}
        onSave={props.onSave}
      >
        <Button variant="outline">
          <ClipboardPlusIcon aria-hidden="true" />
          {t('save_template')}
        </Button>
      </ChangeDialog>
      {!archived && (
        <ChangeDialog
          title={cancel}
          hint={t(cancelled ? 'reinstate_hint' : 'cancel_hint')}
          destructive={!cancelled}
          create={() => ({ type: 'cancel', ...target, cancelled: !cancelled })}
          onSave={props.onSave}
        >
          <Button variant="ghost">
            {cancelled ? <Undo2Icon aria-hidden="true" /> : <BanIcon aria-hidden="true" />}
            {cancel}
          </Button>
        </ChangeDialog>
      )}
      <ChangeDialog
        title={archive}
        hint={t(archived ? 'restore_hint' : 'archive_hint')}
        create={() => ({ type: 'archive', ...target, archived: !archived })}
        onSave={props.onSave}
      >
        <Button variant="ghost">
          {archived ? (
            <ArchiveRestoreIcon aria-hidden="true" />
          ) : (
            <ArchiveIcon aria-hidden="true" />
          )}
          {archive}
        </Button>
      </ChangeDialog>
    </div>
  );
}

function Schedule(props: { plan: Plan }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan } = props;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-heading-4">{t('schedule')}</h3>
        <span className="text-caption text-subtle-foreground">
          {plan.timezone.replaceAll('_', ' ')}
        </span>
      </div>
      <Timeline>
        {plan.times.map((slot) => {
          const date = dateAtOffset(plan.date, slot.dayOffset);
          return (
            <TimelineItem
              key={slot.id}
              highlighted={slot.kind === 'service'}
              className="flex-wrap gap-y-0 py-1.5"
            >
              <time data-numeric dateTime={`${date}T${slot.time}`}>
                {slot.time}
              </time>
              <span className={slot.kind === 'service' ? 'font-semibold text-primary' : undefined}>
                {t(slot.kind)}
                {slot.label && ` · ${slot.label}`}
              </span>
              <span className="ms-auto text-caption text-subtle-foreground">
                {format.dateTime(new Date(date), {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  timeZone: 'UTC',
                })}
              </span>
            </TimelineItem>
          );
        })}
      </Timeline>
    </section>
  );
}

export function PlanDetail(props: {
  plan: Plan;
  types: ServiceType[];
  music?: MusicActions;
  selected: boolean;
  onSave: PlannerActions['change'];
  onBack: () => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan } = props;
  const name = props.types.find((type) => type.id === plan.serviceTypeId)?.name;
  return (
    <article
      className={cn(
        'grid min-w-0 gap-5 pt-2 pb-6 wrap-anywhere',
        !props.selected && 'hidden @2xl:grid',
      )}
    >
      <Button variant="ghost" className="w-fit @2xl:hidden" onClick={props.onBack}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('back')}
      </Button>
      <header className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2 text-label text-primary">
          <time dateTime={plan.date}>
            {format.dateTime(new Date(plan.date), { dateStyle: 'full', timeZone: 'UTC' })}
          </time>
          <Badge variant={plan.cancelled ? 'destructive' : 'secondary'}>
            {t(plan.cancelled ? 'cancelled' : 'draft')}
          </Badge>
          {plan.archived && <Badge variant="outline">{t('archived')}</Badge>}
        </div>
        <h2 className="text-heading-2 text-heading">{plan.title || name}</h2>
        <div className="flex flex-wrap items-center gap-x-3 text-body-sm text-subtle-foreground">
          {plan.title && <span>{name}</span>}
          {plan.venue && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPinIcon className="size-4 shrink-0" aria-hidden="true" />
              {plan.venue}
            </span>
          )}
        </div>
      </header>
      <PlanTools {...props} />
      <section className="grid min-w-0 gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-heading-3 text-heading">{t('order')}</h3>
          {!plan.archived && (
            <div className="flex flex-wrap gap-2">
              {props.music && (
                <ImportCollection plan={plan} music={props.music} onSave={props.onSave} />
              )}
              <OrderEditor plan={plan} music={props.music} onSave={props.onSave} />
            </div>
          )}
        </div>
        {plan.order.items.length || plan.order.targetMinutes ? (
          <OrderView plan={plan} music={props.music} />
        ) : (
          <p className="text-body-sm text-subtle-foreground">{t('empty_order')}</p>
        )}
      </section>
      <Schedule plan={plan} />
      <dl className="grid gap-3">
        {(['theme', 'scripture', 'notes'] as const).map(
          (field) =>
            plan[field] && (
              <div key={field}>
                <dt className="text-heading-4">{t(field)}</dt>
                <dd className="mt-1 text-body-sm whitespace-pre-wrap">{plan[field]}</dd>
              </div>
            ),
        )}
      </dl>
    </article>
  );
}
