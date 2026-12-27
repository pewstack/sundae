import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  BanIcon,
  ClipboardPlusIcon,
  CopyIcon,
  EllipsisIcon,
  PencilIcon,
  Undo2Icon,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Plan, PlannerActions, PlannerSnapshot } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { dateAtOffset } from '../../Schedule';
import { ChangeDialog } from './ChangeDialog';
import { useNewPlan } from './NewPlan';
import type { LeaveEditor } from './PlannerGuard';
import { PrintOrder, SharePlan } from './PlanTools';
import { SeriesArt } from './SeriesArt';
import { useChangeDialog } from './useChangeDialog';

export function ArchivePlan(props: {
  plan: Plan;
  onSave: PlannerActions['change'];
  inMenu?: boolean;
}) {
  const t = useTranslations('Planner');
  const { id, version, archived } = props.plan;
  const title = t(archived ? 'restore' : 'archive');
  const Icon = archived ? ArchiveRestoreIcon : ArchiveIcon;
  return (
    <ChangeDialog
      title={title}
      hint={t(archived ? 'restore_hint' : 'archive_hint')}
      create={() => ({ type: 'archive', id, version, archived: !archived })}
      onSave={props.onSave}
    >
      <Button
        variant={props.inMenu ? 'ghost' : 'outline'}
        className={props.inMenu ? 'justify-start' : undefined}
      >
        <Icon aria-hidden="true" />
        {title}
      </Button>
    </ChangeDialog>
  );
}

function PlanMenu(props: {
  previewReschedule?: PlannerActions['previewReschedule'];
  plan: Plan;
  leave: LeaveEditor;
  onSave: PlannerActions['change'];
  rights: PlannerRights;
  types: PlannerSnapshot['types'];
}) {
  const t = useTranslations('Planner');
  const { plan } = props;
  const start = useNewPlan();
  const { archived, cancelled, order: _order, starts: _starts, ...details } = plan;
  // Keep the menu mounted until the nested editor has received its saved version.
  const { value, setValue, save } = useChangeDialog<boolean>({
    onSave: props.onSave,
    planVersion: plan.version,
  });
  const target = { id: plan.id, version: plan.version };
  if (!(
    props.rights.canCreate ||
    props.rights.canSaveTemplates ||
    props.rights.canChangeStatus ||
    (!archived && props.rights.canEditDetails)
  )) {
    return null;
  }
  const cancel = t(cancelled ? 'reinstate' : 'cancel');
  function closeMenu() {
    setValue(false);
  }

  return (
    <Popover
      open={Boolean(value)}
      onOpenChange={(open) => {
        if (open) {
          props.leave(() => {
            setValue(true);
          });
        } else {
          closeMenu();
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          className="print:hidden"
          size="icon"
          variant="outline"
          id="plan-actions"
          aria-label={t('more')}
          title={t('more')}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-fit gap-0 p-1"
        aria-label={t('more')}
        onInteractOutside={(event) => {
          // The discard prompt lives outside the menu so it can survive a disconnect.
          if (event.target instanceof Element && event.target.closest('[role="alertdialog"]')) {
            event.preventDefault();
          }
        }}
      >
        {props.rights.canEditDetails && !archived && (
          <ChangeDialog
            previewReschedule={props.previewReschedule}
            title={t('edit_plan')}
            hint={t('plan_hint')}
            submit={t('save_plan')}
            types={props.types}
            planVersion={plan.version}
            create={() => ({ type: 'plan', plan: details })}
            onSave={save}
            onDiscard={closeMenu}
          >
            <Button variant="ghost" className="justify-start">
              <PencilIcon aria-hidden="true" />
              {t('edit_plan')}
            </Button>
          </ChangeDialog>
        )}
        {props.rights.canCreate && (
          <Button
            variant="ghost"
            className="justify-start"
            onClick={() => {
              closeMenu();
              start?.({
                trigger: 'plan-actions',
                serviceTypeId: plan.serviceTypeId,
                source: { kind: 'previous', ...target },
                day: dateAtOffset(plan.date, 7),
              });
            }}
          >
            <CopyIcon aria-hidden="true" />
            {t('copy')}
          </Button>
        )}
        {props.rights.canSaveTemplates && (
          <ChangeDialog
            title={t('save_template')}
            hint={t('template_hint')}
            create={() => ({ type: 'saveTemplate', ...target, name: '' })}
            onSave={save}
            onDiscard={closeMenu}
          >
            <Button variant="ghost" className="justify-start">
              <ClipboardPlusIcon aria-hidden="true" />
              {t('save_template')}
            </Button>
          </ChangeDialog>
        )}
        {props.rights.canChangeStatus && !archived && (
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
        {props.rights.canChangeStatus && <ArchivePlan inMenu plan={plan} onSave={save} />}
      </PopoverContent>
    </Popover>
  );
}

function PlanDate(props: {
  plan: Plan;
  adjacent: PlannerSnapshot['adjacent'];
  onPlan: (id: string) => void;
}) {
  const format = useFormatter();
  const t = useTranslations('Planner');
  const { plan } = props;
  const { previous, next } = props.adjacent ?? {};
  return (
    <div className="flex items-center gap-1 text-heading-4">
      {previous && (
        <Button
          className="-ms-2 print:hidden"
          size="icon"
          variant="ghost"
          aria-label={t('previous_plan')}
          title={t('previous_plan')}
          onClick={() => {
            props.onPlan(previous.id);
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
      )}
      <time dateTime={plan.date}>
        {format.dateTime(new Date(plan.date), { dateStyle: 'full', timeZone: 'UTC' })}
      </time>
      {next && (
        <Button
          className="print:hidden"
          size="icon"
          variant="ghost"
          aria-label={t('next_plan')}
          title={t('next_plan')}
          onClick={() => {
            props.onPlan(next.id);
          }}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

export function PlanHeader(props: {
  previewReschedule?: PlannerActions['previewReschedule'];
  plan: Plan;
  snapshot: PlannerSnapshot;
  rights: PlannerRights;
  controls: React.ReactNode;
  leave: LeaveEditor;
  onSave: PlannerActions['change'];
  backToOverview: boolean;
  onBack: () => void;
  onPlan: (id: string) => void;
  getLink: () => string;
  onVerify: () => Promise<boolean>;
}) {
  const t = useTranslations('Planner');
  const { plan, snapshot } = props;
  const { types } = snapshot;
  const name = types.find((entry) => entry.id === plan.serviceTypeId)?.name;
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border py-3 print:break-after-avoid print:py-1">
      <SeriesArt
        series={plan.series}
        className="hidden w-40 shrink-0 rounded-md @3xl/plan:block print:hidden!"
      />
      <div className="grid min-w-0 flex-[1_1_16rem] gap-1">
        <div className="flex flex-wrap items-center gap-x-2 text-body-sm text-subtle-foreground">
          <Button
            id="planner-back"
            className="-my-1 -ms-1 px-1 print:hidden"
            variant="link"
            aria-label={t(props.backToOverview ? 'back_overview' : 'back')}
            onClick={props.onBack}
          >
            {t(props.backToOverview ? 'overview' : 'services')}
          </Button>
          <span aria-hidden="true" className="print:hidden">
            /
          </span>
          {[name, plan.series?.trim()].filter(Boolean).join(' · ')}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-heading-1 text-heading">{plan.title || name}</h1>
          {plan.cancelled && (
            <Badge variant="destructive">
              <BanIcon aria-hidden="true" />
              {t('cancelled')}
            </Badge>
          )}
          {plan.archived && <Badge variant="outline">{t('archived')}</Badge>}
        </div>
        <PlanDate plan={plan} adjacent={snapshot.adjacent} onPlan={props.onPlan} />
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-2 print:hidden">
        {props.controls}
        <PrintOrder onVerify={props.onVerify} />
        {!plan.archived && (
          <SharePlan
            plan={plan}
            serviceName={name}
            getLink={props.getLink}
            onVerify={props.onVerify}
          />
        )}
        <PlanMenu
          previewReschedule={props.previewReschedule}
          rights={props.rights}
          leave={props.leave}
          plan={plan}
          types={types}
          onSave={props.onSave}
        />
      </div>
    </header>
  );
}
