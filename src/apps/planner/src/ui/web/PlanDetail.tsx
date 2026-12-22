import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import { Timeline, TimelineItem } from '@sundae/design-system/components/timeline';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  BanIcon,
  ClipboardPlusIcon,
  CopyIcon,
  EllipsisIcon,
  EyeIcon,
  MapPinIcon,
  PencilIcon,
  Undo2Icon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  MusicActions,
  Plan,
  PlannerActions,
  PlannerSnapshot,
  ServiceType,
} from '../../contracts';
import { dateAtOffset } from '../../Schedule';
import { ChangeDialog } from './ChangeDialog';
import { CompletionDialog } from './CompletionDialog';
import { ImportCollection } from './MusicDialog';
import { OrderEditor } from './OrderEditor';
import { OrderView } from './OrderView';
import type { ServiceSelection } from './OrderView';
import { MemberTools, PublicationInfo, Review } from './PublicationTools';
import { ServiceTeam } from './Team';

function PlanMenu(props: {
  plan: Plan;
  onSave: PlannerActions['change'];
  canChangeStatus: boolean;
}) {
  const t = useTranslations('Planner');
  const { plan } = props;
  const { archived, cancelled } = plan;
  const [open, setOpen] = useState(false);
  const target = { id: plan.id, version: plan.version };
  const save: PlannerActions['change'] = async (change) => {
    const result = await props.onSave(change);
    if (result === 'ok') {
      setOpen(false);
    }
    return result;
  };
  const archive = t(archived ? 'restore' : 'archive');
  const cancel = t(cancelled ? 'reinstate' : 'cancel');
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          className="print:hidden"
          size="icon"
          variant="ghost"
          aria-label={t('more')}
          title={t('more')}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-fit gap-0 p-1" aria-label={t('more')}>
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
          onSave={save}
        >
          <Button variant="ghost" className="justify-start">
            <CopyIcon aria-hidden="true" />
            {t('copy')}
          </Button>
        </ChangeDialog>
        <ChangeDialog
          title={t('save_template')}
          hint={t('template_hint')}
          create={() => ({ type: 'saveTemplate', ...target, name: '' })}
          onSave={save}
        >
          <Button variant="ghost" className="justify-start">
            <ClipboardPlusIcon aria-hidden="true" />
            {t('save_template')}
          </Button>
        </ChangeDialog>
        {props.canChangeStatus && !archived && (
          <ChangeDialog
            title={cancel}
            hint={t(cancelled ? 'reinstate_hint' : 'cancel_hint')}
            destructive={!cancelled}
            create={() => ({ type: 'cancel', ...target, cancelled: !cancelled })}
            onSave={save}
          >
            <Button variant="ghost" className="justify-start">
              {cancelled ? <Undo2Icon aria-hidden="true" /> : <BanIcon aria-hidden="true" />}
              {cancel}
            </Button>
          </ChangeDialog>
        )}
        {props.canChangeStatus && (
          <ChangeDialog
            title={archive}
            hint={t(archived ? 'restore_hint' : 'archive_hint')}
            create={() => ({ type: 'archive', ...target, archived: !archived })}
            onSave={save}
          >
            <Button variant="ghost" className="justify-start">
              {archived ? (
                <ArchiveRestoreIcon aria-hidden="true" />
              ) : (
                <ArchiveIcon aria-hidden="true" />
              )}
              {archive}
            </Button>
          </ChangeDialog>
        )}
      </PopoverContent>
    </Popover>
  );
}

function PlanTools(props: {
  plan: Plan;
  types: ServiceType[];
  onSave: PlannerActions['change'];
  onPreview: () => void;
  onPublished?: () => void;
}) {
  const t = useTranslations('Planner');
  const { archived: _archived, cancelled, order: _order, starts: _starts, ...plan } = props.plan;
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <ChangeDialog
        title={t('edit_plan')}
        hint={t('plan_hint')}
        submit={t('save_plan')}
        types={props.types}
        planVersion={plan.version}
        create={() => ({ type: 'plan', plan })}
        onSave={props.onSave}
      >
        <Button variant="outline">
          <PencilIcon aria-hidden="true" />
          {t('edit_plan')}
        </Button>
      </ChangeDialog>
      {!cancelled && (
        <Button variant="outline" onClick={props.onPreview}>
          <EyeIcon aria-hidden="true" />
          {t('preview')}
        </Button>
      )}
      {props.onPublished && (
        <Button variant="ghost" onClick={props.onPublished}>
          {t('view_published')}
        </Button>
      )}
    </div>
  );
}

function Schedule(props: { plan: Plan }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan } = props;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 print:break-after-avoid">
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
              className="flex-wrap gap-y-0 py-1.5 print:break-inside-avoid print:py-0.5"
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

function PlanHeading(props: {
  plan: Plan;
  snapshot: PlannerSnapshot;
  preview: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, preview } = props;
  const { types, publication, pendingChanges } = props.snapshot;
  const draft = Boolean(pendingChanges);
  const name = draft
    ? types.find((entry) => entry.id === plan.serviceTypeId)?.name
    : publication?.serviceName;
  return (
    <header className="grid gap-1">
      <div className="flex flex-wrap items-center gap-2 text-label text-primary">
        <time dateTime={plan.date}>
          {format.dateTime(new Date(plan.date), { dateStyle: 'full', timeZone: 'UTC' })}
        </time>
        {plan.cancelled && (
          <Badge variant="destructive">
            <BanIcon aria-hidden="true" />
            {t('cancelled')}
          </Badge>
        )}
        {draft && (preview || !publication || Boolean(pendingChanges?.length)) ? (
          <Badge variant="secondary">{t(preview ? 'preview' : 'draft')}</Badge>
        ) : (
          <Badge variant="published">{t('published')}</Badge>
        )}
        {plan.archived && <Badge variant="outline">{t('archived')}</Badge>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading-2 text-heading">{plan.title || name}</h2>
        {props.children}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 text-body-sm text-subtle-foreground">
        {plan.title && <span>{name}</span>}
        {plan.venue && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPinIcon className="size-4 shrink-0" aria-hidden="true" />
            {plan.venue}
          </span>
        )}
      </div>
      {publication && !preview && (
        <PublicationInfo publication={publication} timezone={plan.timezone} />
      )}
    </header>
  );
}

function PlanOrder(props: {
  plan: Plan;
  service: ServiceSelection;
  editing: boolean;
  members?: PlannerSnapshot['musicians'];
  leaders?: PlannerSnapshot['leaders'];
  music?: MusicActions;
  onSave: PlannerActions['change'];
  changed: boolean;
}) {
  const t = useTranslations('Planner');
  const { plan, editing, service } = props;
  return (
    <section className="grid min-w-0 gap-2 print:block">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-heading-3 text-heading">{t('order')}</h3>
        {editing && !plan.archived && (
          <div className="flex flex-wrap gap-2 print:hidden">
            {props.music && (
              <ImportCollection plan={plan} music={props.music} onSave={props.onSave} />
            )}
            <OrderEditor
              members={props.members}
              leaders={props.leaders}
              service={service}
              plan={plan}
              music={props.music}
              onSave={props.onSave}
            />
          </div>
        )}
      </div>
      {plan.order.items.length || plan.order.targetMinutes ? (
        <OrderView service={service} plan={plan} music={props.music} changed={props.changed} />
      ) : (
        <p className="text-body-sm text-subtle-foreground">{t('empty_order')}</p>
      )}
    </section>
  );
}

export function PlanDetail(props: {
  plan: Plan;
  service: ServiceSelection;
  snapshot: PlannerSnapshot;
  music?: MusicActions;
  canEdit: boolean;
  canPublish: boolean;
  completion?: PlannerActions['completion'];
  onSchedule?: PlannerActions['schedule'];
  changed: boolean;
  getLink: () => string;
  onVerify: () => Promise<boolean>;
  onSwitch: () => void;
  selected: boolean;
  onSave: PlannerActions['change'];
  onBack: () => void;
}) {
  const t = useTranslations('Planner');
  const { plan } = props;
  const [preview, setPreview] = useState(false);
  const { types, publication, pendingChanges } = props.snapshot;
  const type = types.find((entry) => entry.id === plan.serviceTypeId);
  const draft = Boolean(pendingChanges);
  const editing = draft && !preview;
  return (
    <article
      className={cn(
        'grid min-w-0 gap-4 pt-2 pb-6 wrap-anywhere print:block print:pb-0 print:space-y-2 print:text-black',
        !props.selected && 'hidden @2xl:grid',
      )}
    >
      <style>{`@media print {
        [data-slot="dialog-content"], [data-slot="dialog-overlay"], [data-slot="popover-content"] { display: none !important }
        [data-slot="workspace-content"] article * { color: black !important }
        [data-slot="workspace-content"] article [data-slot="badge"] { border: 1px solid }
      }`}</style>
      <Button
        id="planner-back"
        variant="ghost"
        className="w-fit @2xl:hidden print:hidden"
        onClick={props.onBack}
      >
        <ArrowLeftIcon aria-hidden="true" />
        {t('back')}
      </Button>
      <PlanHeading plan={plan} snapshot={props.snapshot} preview={preview}>
        {editing && (
          <PlanMenu
            plan={plan}
            onSave={props.onSave}
            canChangeStatus={!publication || props.canPublish}
          />
        )}
      </PlanHeading>
      {editing && !plan.archived && (
        <PlanTools
          plan={plan}
          types={types}
          onSave={props.onSave}
          onPublished={publication ? props.onSwitch : undefined}
          onPreview={() => {
            setPreview(true);
          }}
        />
      )}
      {preview && type && pendingChanges && (
        <Review
          plan={plan}
          serviceTypeVersion={type.version}
          changes={pendingChanges}
          canPublish={props.canPublish}
          needsSongsAccess={Boolean(props.snapshot.requiresSongsToPublish && !props.music)}
          onSave={props.onSave}
          onClose={() => {
            setPreview(false);
          }}
        />
      )}
      {!draft && publication && (
        <MemberTools
          plan={plan}
          publication={publication}
          getLink={props.getLink}
          onVerify={props.onVerify}
          onEdit={props.canEdit ? props.onSwitch : undefined}
        />
      )}
      {props.completion && (
        <div className="flex flex-wrap gap-2 print:hidden">
          {plan.times.map((slot) => {
            const report = props.snapshot.completions?.find((row) => row.serviceId === slot.id);
            return (
              report &&
              props.completion && (
                <CompletionDialog
                  key={slot.id}
                  time={slot.time}
                  report={report}
                  members={props.snapshot.musicians}
                  actions={props.completion}
                  music={props.music}
                />
              )
            );
          })}
        </div>
      )}
      <PlanOrder
        members={props.snapshot.musicians}
        plan={plan}
        service={props.service}
        editing={editing}
        leaders={props.snapshot.leaders}
        music={props.music}
        onSave={props.onSave}
        changed={props.changed}
      />
      {editing && props.snapshot.team && props.onSchedule && (
        <ServiceTeam plan={plan} team={props.snapshot.team} onChange={props.onSchedule} />
      )}
      <Schedule plan={plan} />
      <dl className="grid gap-3 print:gap-1">
        {(
          ['series', 'season', 'theme', 'speaker', 'worshipLeader', 'scripture', 'notes'] as const
        ).map(
          (field) =>
            plan[field] && (
              <div key={field} className="print:break-inside-avoid">
                <dt className="text-heading-4">{t(field)}</dt>
                <dd className="mt-1 text-body-sm whitespace-pre-wrap">{plan[field]}</dd>
              </div>
            ),
        )}
      </dl>
    </article>
  );
}
