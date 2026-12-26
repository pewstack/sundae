'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@sundae/design-system/components/popover';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { cn } from '@sundae/design-system/lib/utils';
import { EllipsisIcon, RefreshCwIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'use-intl';
import { localClock } from '../../Availability';
import type {
  LiveTime,
  LiveAudience,
  OverviewView,
  Plan,
  PlannerActions,
  PlannerPanel,
  PlannerChange,
  PlannerResult,
  PlannerSnapshot,
  PlannerView,
} from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { dateAtOffset, localDate } from '../../Schedule';
import { slotMinutes } from '../../Volunteers';
import { LibraryDialog } from './MediaLibrary';
import type { Library } from './MediaLibrary';
import { CreationWorkspace, initialPlanDay, NewPlan } from './NewPlan';
import { PlanDetail } from './PlanDetail';
import { PlanList } from './PlanList';
import { GuardedActivity } from './PlannerGuard';
import { PlannerControls } from './PlannerSettings';
import { ServiceTypes, TypeEditor } from './ServiceTypes';
import { Templates } from './Templates';
import { usePlanNavigation } from './usePlanNavigation';
import type { Navigate, PlanNavigation } from './usePlanNavigation';

export function PlannerUnavailable() {
  const t = useTranslations('Planner');
  return (
    <Alert variant="warning" className="mt-4">
      {t('unavailable')}
    </Alert>
  );
}

function savedPlanTab(plan: Pick<Plan, 'date' | 'timezone' | 'times' | 'cancelled'>) {
  const now = new Date();
  const today = localDate(plan.timezone, now);
  const upcoming = plan.times.some((slot) => {
    if (slot.kind !== 'service') {
      return false;
    }
    const day = dateAtOffset(plan.date, slot.dayOffset);
    if (day >= today) {
      return true;
    }
    if (plan.cancelled || day < dateAtOffset(today, -2)) {
      return false;
    }
    const wall = `${day}T${slot.time}`;
    const cutoff = now.getTime() - slotMinutes(slot) * 60_000;
    if (typeof Temporal === 'undefined') {
      return wall > localClock(plan.timezone)(cutoff);
    }
    // PostgreSQL uses the later instant when a local clock repeats.
    const start = Temporal.ZonedDateTime.from(`${wall}[${plan.timezone}]`, {
      disambiguation: 'later',
    });
    return start.epochMilliseconds > cutoff;
  });
  return upcoming ? 'upcoming' : 'past';
}

function savedPlan(change: PlannerChange, active?: Plan) {
  if (change.type === 'plan') {
    return { ...change.plan, cancelled: change.plan.id === active?.id && active.cancelled };
  }
  if (active && change.type === 'copy') {
    return { ...active, id: change.newId, date: change.date, cancelled: false };
  }
  if (active && change.type === 'cancel') {
    return { ...active, cancelled: change.cancelled };
  }
  return active;
}

function afterChange(
  change: PlannerChange,
  view: PlannerView,
  snapshot: PlannerSnapshot,
): PlannerView | undefined {
  if (['serviceType', 'order', 'note', 'importCollection'].includes(change.type)) {
    return undefined;
  }
  if (change.type === 'publish') {
    return { ...view, plan: change.id, published: true };
  }
  if (change.type === 'archive' && change.archived) {
    return { ...view, tab: 'archived', plan: change.id, page: 0 };
  }
  const plan = savedPlan(change, snapshot.active);
  if (!plan) {
    return undefined;
  }
  const { id } = plan;
  const tab = savedPlanTab(plan);
  if (change.type === 'cancel' && tab === view.tab) {
    return undefined;
  }
  if (
    change.type === 'plan' &&
    tab === view.tab &&
    plan.id === snapshot.active?.id &&
    plan.date === snapshot.active.date &&
    plan.serviceTypeId === snapshot.active.serviceTypeId &&
    plan.timezone === snapshot.active.timezone
  ) {
    return { ...view, plan: plan.id };
  }
  return {
    tab,
    layout: view.layout,
    month: view.month,
    day: view.day,
    serviceTypeId: view.serviceTypeId && plan.serviceTypeId,
    plan: id,
    returnTo: id === view.plan ? view.returnTo : undefined,
    page: 0,
  };
}

function useAccess(actions: PlannerActions, snapshot: PlannerSnapshot) {
  const [restriction, setRestriction] = useState<'revoked' | PlannerSnapshot>();
  const [status, setStatus] = useState<'verified' | 'disconnected' | 'unavailable'>('verified');
  const requests = useRef(0);
  // A refresh can replace notes and team warnings without changing the draft version.
  const [outdated, setOutdated] = useState<{
    snapshot: PlannerSnapshot;
    hiddenNoteIds?: string[];
  }>();
  const changed = outdated?.snapshot === snapshot;

  function revoke() {
    requests.current += 1;
    setStatus('unavailable');
  }

  async function verify() {
    requests.current += 1;
    const { current } = requests;
    try {
      const access = await actions.verify();
      if (!access) {
        revoke();
        return false;
      }
      // An older response must never reopen a disconnected or revoked workspace.
      if (current !== requests.current) {
        return false;
      }
      // Only a temporary archive can keep unsaved chart edits across a refresh.
      const nextRestriction = access.musicSuspended ? snapshot : 'revoked';
      setRestriction(access.music ? undefined : nextRestriction);
      setOutdated(access.changed ? { snapshot, hiddenNoteIds: access.hiddenNoteIds } : undefined);
      setStatus('verified');
      return !access.changed;
    } catch {
      if (current === requests.current) {
        setStatus('disconnected');
      }
      return false;
    }
  }

  const checkVisible = useEffectEvent(() => {
    if (status !== 'unavailable' && document.visibilityState === 'visible') {
      void verify();
    }
  });

  // Recheck long-lived tabs without replacing the base version of an open editor.
  useEffect(() => {
    function checkAccess() {
      checkVisible();
    }
    const timer = window.setInterval(checkAccess, 30_000);
    window.addEventListener('focus', checkAccess);
    window.addEventListener('online', checkAccess);
    window.addEventListener('pageshow', checkAccess);
    return () => {
      requests.current += 1;
      window.clearInterval(timer);
      window.removeEventListener('focus', checkAccess);
      window.removeEventListener('online', checkAccess);
      window.removeEventListener('pageshow', checkAccess);
    };
  }, []);

  const suspended = restriction === snapshot || snapshot.musicSuspended;
  const musicRevoked = restriction === 'revoked';
  const hidden = changed && outdated.hiddenNoteIds;
  return {
    verify,
    changed,
    snapshot: hidden
      ? {
          ...snapshot,
          extraNotes: snapshot.extraNotes?.filter((note) => !hidden.includes(note.id)),
        }
      : snapshot,
    music: musicRevoked || suspended ? undefined : actions.music,
    musicSuspended: !musicRevoked && suspended,
    completion: musicRevoked && actions.music ? undefined : actions.completion,
    status,
    revoke,
  };
}

function workspaceSection(options: {
  snapshot: PlannerSnapshot;
  view?: PlannerView;
  canViewDrafts: boolean;
}) {
  const { snapshot, view, canViewDrafts } = options;
  if (snapshot.templates) {
    return 'templates';
  }
  if (!view) {
    return 'service_types';
  }
  if (view.plan) {
    const allowed = snapshot.pendingChanges ? canViewDrafts : Boolean(snapshot.publication);
    return allowed && snapshot.active?.id === view.plan ? 'detail' : 'unavailable';
  }
  return 'plans';
}

type WorkspaceProps = {
  library?: Library;
  churchName: string;
  rights: PlannerRights;
  monitorLink?: (time: LiveTime, display: LiveAudience) => string;
  getMemberLink: (target: { plan: string; serviceId?: string }) => string;
  snapshot: PlannerSnapshot;
  actions: PlannerActions;
  view?: PlannerView;
  onNavigate: Navigate;
  onOverview?: (view?: OverviewView) => void;
  scheduleLink?: string;
  songLink?: (arrangementId: string) => string;
  onRefresh: () => void;
  onTemplates: () => void;
};

type DetailSelection = Pick<PlannerView, 'panel' | 'serviceId' | 'positionId' | 'itemId'>;

function sameSelection(source?: PlannerView, view?: PlannerView) {
  return (
    source?.plan === view?.plan &&
    source?.panel === view?.panel &&
    source?.serviceId === view?.serviceId &&
    source?.positionId === view?.positionId &&
    source?.itemId === view?.itemId &&
    source?.published === view?.published
  );
}

// Update the visible panel immediately, including while the host replaces the URL.
function useDetailSelection(props: WorkspaceProps) {
  const { view, snapshot, onNavigate } = props;
  const [source, setSource] = useState(view);
  const [selection, setSelection] = useState<DetailSelection>(view ?? {});
  if (!sameSelection(source, view)) {
    setSource(view);
    setSelection(view ?? {});
  }
  const slot = snapshot.active?.times.find(
    (time) =>
      (time.kind === 'service' || selection.panel === 'teams') && time.id === selection.serviceId,
  );
  const selected = selection.panel === 'live' ? selection.serviceId : slot?.id;

  function select(next: DetailSelection) {
    if (view?.plan) {
      setSelection(next);
      onNavigate({ ...view, positionId: undefined, ...next, itemId: undefined }, { replace: true });
    }
  }

  return {
    service: {
      selected,
      startId: slot?.kind === 'service' ? selected : undefined,
      onSelect: (serviceId: string) => {
        select({ panel: selection.panel, serviceId: serviceId || undefined });
      },
    },
    panel: selection.panel,
    itemId: !selection.panel || selection.panel === 'order' ? selection.itemId : undefined,
    positionId: selection.panel === 'teams' ? selection.positionId : undefined,
    invalidService: Boolean(selection.serviceId && !selected),
    onPosition: (positionId?: string) => {
      select({ panel: 'teams', serviceId: selected, positionId });
    },
    onPanel: (panel: PlannerPanel, options?: { timeId?: string }) => {
      const start = slot?.kind === 'service' ? selected : undefined;
      select({ panel, serviceId: options ? options.timeId : start });
    },
  };
}

function listView(view: PlannerView, canViewDrafts: boolean): PlannerView {
  const {
    plan: _plan,
    serviceId: _service,
    panel: _panel,
    itemId: _item,
    positionId: _position,
    returnTo: _return,
    ...list
  } = view;
  return { ...list, published: canViewDrafts ? false : view.published };
}

type ContentProps = WorkspaceProps & { navigation: PlanNavigation };

type Refresh = { pending: boolean; onRefresh: () => void };

function RefreshButton(props: Refresh) {
  const t = useTranslations('Planner');
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={t('refresh')}
      title={t('refresh')}
      loading={props.pending}
      onClick={props.onRefresh}
    >
      <RefreshCwIcon aria-hidden="true" />
    </Button>
  );
}

function IndexTools(props: { refresh: Refresh; library?: Library; plans: boolean }) {
  const t = useTranslations('Planner');
  const { onRefresh: handleRefresh } = props.refresh;
  if (!props.library) {
    return <RefreshButton {...props.refresh} />;
  }
  return (
    <>
      <div className={cn('flex flex-wrap items-center gap-2', props.plans && 'max-md:hidden')}>
        <RefreshButton {...props.refresh} />
        <LibraryDialog actions={props.library} />
      </div>
      {props.plans && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="md:hidden"
              aria-label={t('more')}
              title={t('more')}
            >
              <EllipsisIcon aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-fit gap-0 p-1" aria-label={t('more')}>
            <LibraryDialog actions={props.library} inMenu />
            <PopoverClose asChild>
              <Button
                variant="ghost"
                className="justify-start"
                loading={props.refresh.pending}
                onClick={handleRefresh}
              >
                <RefreshCwIcon aria-hidden="true" />
                {t('refresh')}
              </Button>
            </PopoverClose>
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}

type IndexProps = Pick<
  WorkspaceProps,
  'view' | 'snapshot' | 'churchName' | 'rights' | 'library'
> & {
  refresh: Refresh;
  onSave: PlannerActions['change'];
};

function CreateAction(props: IndexProps) {
  const { snapshot, view, rights } = props;
  const { types } = snapshot;
  const initial = types.find((type) => type.id === view?.serviceTypeId) ?? types[0];
  if (view && initial) {
    return rights.canCreate && <NewPlan initial={initial} day={initialPlanDay(view, snapshot)} />;
  }
  return (
    !rights.restriction &&
    rights.canManageTypes && <TypeEditor timezone={snapshot.timezone} onSave={props.onSave} />
  );
}

function IndexHeader(props: IndexProps) {
  const t = useTranslations('Planner');
  const { snapshot, view } = props;
  const { templates } = snapshot;
  const heading = view ? 'services' : 'service_types';
  const plans = view && !templates;
  const setup = !templates && !view?.published;
  return (
    <WorkspacePageHeader
      className={cn(
        plans && '[&>div:first-child]:flex-initial',
        !templates && !view && '@container @max-2xl:*:order-none @max-2xl:*:basis-full',
      )}
      heading={t(templates ? 'templates' : heading)}
      metadata={!plans && props.churchName}
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <IndexTools
            refresh={props.refresh}
            library={setup ? props.library : undefined}
            plans={Boolean(plans)}
          />
          {setup && <CreateAction {...props} />}
        </div>
      }
    />
  );
}

function guardStaffing<Input, Result>(
  action: ((input: Input) => Promise<Result>) | undefined,
  revoke: () => void,
) {
  return (
    action &&
    (async (input: Input) => {
      const result = await action(input);
      if (result === 'unavailable') {
        revoke();
      }
      return result;
    })
  );
}

function WorkspaceContent(props: ContentProps & { access: ReturnType<typeof useAccess> }) {
  const t = useTranslations('Planner');
  const { view, snapshot, rights } = props;
  const canViewDrafts = rights.canViewDrafts && !view?.published;
  const { types, active, templates } = snapshot;
  const selection = useDetailSelection(props);
  const { service } = selection;
  const panel = selection.panel === 'review' ? 'order' : selection.panel;
  const returnTo = view?.returnTo;

  function back() {
    if (returnTo && props.onOverview) {
      const { type: _type, ...overview } = returnTo;
      props.onOverview(overview);
    } else if (view) {
      props.onNavigate(listView(view, rights.canViewDrafts));
    }
  }
  const [pending, startTransition] = useTransition();
  const { music, completion, revoke, changed, verify } = props.access;

  async function save(change: PlannerChange): Promise<PlannerResult> {
    try {
      const result = await props.actions.change(change);
      if (result === 'unavailable') {
        revoke();
      }
      if (result !== 'ok') {
        return result;
      }
      if (change.type === 'saveTemplate') {
        props.onTemplates();
      } else if (view) {
        const next = afterChange(change, view, snapshot);
        if (next) {
          props.onNavigate({
            ...next,
            itemId: undefined,
            positionId: undefined,
            panel:
              next.plan === active?.id && !(next.published && panel === 'teams')
                ? panel
                : undefined,
            serviceId: next.plan === active?.id ? service.selected : undefined,
          });
        }
      }
      return result;
    } catch {
      return 'failed';
    }
  }

  const section = workspaceSection({ snapshot, view, canViewDrafts });
  const disconnected = props.access.status === 'disconnected';
  const refresh = {
    pending,
    onRefresh() {
      startTransition(() => {
        void verify();
        props.onRefresh();
      });
    },
  };
  const warning = changed && (
    <Alert variant="warning" className="mt-2 print:hidden">
      {t('version_changed')}
    </Alert>
  );

  const backToOverview = Boolean(returnTo && props.onOverview);
  if (section === 'unavailable') {
    return disconnected ? null : (
      <>
        <Button id="planner-back" variant="link" onClick={back}>
          {t(backToOverview ? 'back_overview' : 'back')}
        </Button>
        <PlannerUnavailable />
      </>
    );
  }
  if (section === 'detail' && active && view) {
    return (
      <div data-private="" className="wrap-anywhere">
        {!disconnected && warning}
        <PlanDetail
          key={active.id}
          library={props.library}
          disconnected={disconnected}
          plan={active}
          {...selection}
          previewReschedule={guardStaffing(props.actions.previewReschedule, revoke)}
          automatic={guardStaffing(props.actions.automatic, revoke)}
          live={props.actions.live}
          monitorLink={props.monitorLink}
          mailing={props.actions.mailing}
          candidates={props.actions.candidates}
          onRefresh={props.onRefresh}
          backToOverview={backToOverview}
          music={music}
          musicSuspended={props.access.musicSuspended}
          songLink={props.songLink}
          snapshot={props.access.snapshot}
          completion={completion}
          onSchedule={guardStaffing(props.actions.schedule, revoke)}
          rights={rights}
          changed={changed}
          refresh={<RefreshButton {...refresh} />}
          onVerify={verify}
          getLink={() => props.getMemberLink({ plan: active.id, serviceId: service.startId })}
          onSwitch={() => {
            props.onNavigate({
              ...view,
              serviceId: service.startId,
              published: canViewDrafts,
              panel: panel === 'teams' ? undefined : panel,
              itemId: undefined,
              positionId: undefined,
            });
          }}
          onPlan={(plan) => {
            props.onNavigate({
              ...view,
              plan,
              panel,
              serviceId: undefined,
              itemId: undefined,
              positionId: undefined,
            });
          }}
          onSave={save}
          onBack={back}
        />
      </div>
    );
  }
  const handleConfigure = props.actions.configure;
  const index = (
    <div data-private="" className="wrap-anywhere">
      <IndexHeader
        library={props.library}
        view={view}
        snapshot={snapshot}
        churchName={props.churchName}
        rights={rights}
        refresh={refresh}
        onSave={save}
      />
      {warning}
      {view && section === 'plans' && (
        <PlanList
          rights={rights}
          onOverview={props.onOverview}
          canViewDrafts={canViewDrafts}
          canCreate={canViewDrafts && rights.canCreate}
          view={view}
          snapshot={snapshot}
          onSave={save}
          scheduleLink={props.scheduleLink}
          navigation={props.navigation}
        />
      )}
      {templates && <Templates templates={templates} types={types} rights={rights} />}
      {section === 'service_types' && (
        <PlannerControls settings={snapshot.settings} types={types} onSave={handleConfigure} />
      )}
      {section === 'service_types' && (
        <ServiceTypes
          library={props.library}
          recurring={snapshot.recurring}
          types={types}
          canEdit={rights.canManageTypes}
          onSave={save}
        />
      )}
    </div>
  );
  return <GuardedActivity disconnected={disconnected}>{index}</GuardedActivity>;
}

function Workspace(props: ContentProps) {
  const t = useTranslations('Planner');
  const access = useAccess(props.actions, props.snapshot);
  const handleRepeat = props.actions.repeat;
  if (access.status === 'unavailable') {
    return <PlannerUnavailable />;
  }
  const disconnected = access.status === 'disconnected';
  return (
    <>
      {disconnected && (
        <Alert variant="warning" className="mt-4">
          {t('disconnected')}
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => {
              void access.verify();
            }}
          >
            {t('refresh')}
          </Button>
        </Alert>
      )}
      <CreationWorkspace
        types={props.snapshot.types}
        disconnected={disconnected}
        draft={props.rights.canCreate && !props.view?.published ? props.actions.draft : undefined}
        onRevoke={() => {
          access.revoke();
        }}
        onRepeat={handleRepeat}
        onSave={async (change) => {
          const result = await props.actions.change(change);
          if (result === 'ok') {
            const next = afterChange(
              change,
              props.view ?? { tab: 'upcoming', page: 0 },
              props.snapshot,
            );
            if (next) {
              props.onNavigate(next);
            }
          }
          return result;
        }}
        onPeriod={(period) => props.onOverview?.(period)}
      >
        <WorkspaceContent {...props} access={access} />
      </CreationWorkspace>
    </>
  );
}

export function PlannerWorkspace(props: WorkspaceProps & { workspaceKey: string }) {
  const navigation = usePlanNavigation(props);
  return <Workspace key={props.workspaceKey} {...props} navigation={navigation} />;
}
