'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { CalendarDaysIcon, PlusIcon, RefreshCwIcon } from 'lucide-react';
import {
  Activity,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useTranslations } from 'use-intl';
import type {
  PlannerActions,
  PlannerChange,
  PlannerResult,
  PlannerSnapshot,
  PlannerView,
  ServiceType,
} from '../../contracts';
import { localDate } from '../../Schedule';
import { ChangeDialog } from './ChangeDialog';
import { PlanDetail } from './PlanDetail';
import { newPlan } from './PlanFields';
import { PlanList } from './PlanList';
import { ServiceTypes, TypeEditor } from './ServiceTypes';
import { Templates } from './Templates';

export function PlannerUnavailable() {
  const t = useTranslations('Planner');
  return (
    <Alert variant="warning" className="mt-4">
      {t('unavailable')}
    </Alert>
  );
}

function afterChange(
  change: PlannerChange,
  view: PlannerView,
  snapshot: PlannerSnapshot,
): PlannerView | undefined {
  if (
    change.type === 'serviceType' ||
    change.type === 'cancel' ||
    change.type === 'order' ||
    change.type === 'importCollection'
  ) {
    return undefined;
  }
  if (change.type === 'publish') {
    return { ...view, plan: change.id, published: true };
  }
  if (change.type === 'archive' && change.archived) {
    return { ...view, tab: 'archived', plan: change.id, page: 0 };
  }
  const plan = change.type === 'plan' ? change.plan : snapshot.active;
  if (!plan) {
    return undefined;
  }
  if (
    change.type === 'plan' &&
    plan.id === snapshot.active?.id &&
    plan.date === snapshot.active.date &&
    plan.serviceTypeId === snapshot.active.serviceTypeId &&
    plan.timezone === snapshot.active.timezone
  ) {
    return { ...view, plan: plan.id };
  }
  const date = change.type === 'copy' ? change.date : plan.date;
  return {
    tab: date < localDate(plan.timezone) ? 'past' : 'upcoming',
    serviceTypeId: view.serviceTypeId && plan.serviceTypeId,
    plan: change.type === 'copy' ? change.newId : plan.id,
    page: 0,
  };
}

function useAccess(actions: PlannerActions, snapshot: PlannerSnapshot) {
  const [musicRevoked, setMusicRevoked] = useState(false);
  const [status, setStatus] = useState<'verified' | 'disconnected' | 'unavailable'>('verified');
  const requests = useRef(0);
  // A refresh can replace team warnings without changing the draft version.
  const [outdated, setOutdated] = useState<PlannerSnapshot>();
  const changed = outdated === snapshot;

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
      setMusicRevoked(!access.music);
      setOutdated(access.changed ? snapshot : undefined);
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

  return {
    verify,
    changed,
    music: musicRevoked ? undefined : actions.music,
    completion: musicRevoked && actions.music ? undefined : actions.completion,
    status,
    revoke,
  };
}

function CreatePlan(props: {
  initial?: ServiceType;
  snapshot: PlannerSnapshot;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const { initial } = props;
  if (!initial) {
    return <TypeEditor timezone={props.snapshot.timezone} onSave={props.onSave} />;
  }
  return (
    <ChangeDialog
      title={t('new_plan')}
      hint={t('plan_hint')}
      submit={t('save_plan')}
      create={() => ({ type: 'plan', plan: newPlan(initial) })}
      types={props.snapshot.types}
      onSave={props.onSave}
    >
      <Button>
        <PlusIcon aria-hidden="true" />
        {t('new_plan')}
      </Button>
    </ChangeDialog>
  );
}

function workspaceSection(options: {
  snapshot: PlannerSnapshot;
  view?: PlannerView;
  canEdit: boolean;
}) {
  const { snapshot, view, canEdit } = options;
  if (snapshot.templates) {
    return 'templates';
  }
  if (!view) {
    return 'service_types';
  }
  if (view.plan) {
    const allowed = snapshot.pendingChanges ? canEdit : Boolean(snapshot.publication);
    return allowed && snapshot.active?.id === view.plan ? 'detail' : 'unavailable';
  }
  if (!snapshot.types.length) {
    return canEdit ? 'service_types' : 'no_published';
  }
  return 'plans';
}

type WorkspaceProps = {
  churchName: string;
  canEdit: boolean;
  canPublish: boolean;
  getMemberLink: (target: { plan: string; serviceId?: string }) => string;
  snapshot: PlannerSnapshot;
  actions: PlannerActions;
  view?: PlannerView;
  onNavigate: (view: PlannerView) => void;
  onRefresh: () => void;
  onTemplates: () => void;
};

function useServiceSelection(props: WorkspaceProps) {
  const [selected, setSelected] = useState(props.view?.serviceId);
  const slot = props.snapshot.active?.times.find(
    (time) => time.kind === 'service' && time.id === selected,
  );
  return { selected: slot?.id, onSelect: setSelected };
}

function WorkspaceContent(props: WorkspaceProps & { access: ReturnType<typeof useAccess> }) {
  const t = useTranslations('Planner');
  const { view, snapshot } = props;
  const canEdit = props.canEdit && !view?.published;
  const { types, active, templates } = snapshot;
  const service = useServiceSelection(props);
  const handleSchedule = props.actions.schedule;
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
      } else if (change.type === 'useTemplate') {
        const template = templates?.find((item) => item.id === change.id);
        props.onNavigate({
          tab:
            change.date < localDate(template?.timezone ?? snapshot.timezone) ? 'past' : 'upcoming',
          plan: change.newId,
          page: 0,
        });
      } else if (view) {
        const next = afterChange(change, view, snapshot);
        if (next) {
          props.onNavigate({
            ...next,
            serviceId: next.plan === active?.id ? service.selected : undefined,
          });
        }
      }
      return result;
    } catch {
      return 'failed';
    }
  }

  const heading = view ? 'plans' : 'service_types';
  const initial = types.find((type) => type.id === view?.serviceTypeId) ?? types[0];
  const section = workspaceSection({ snapshot, view, canEdit });
  const refresh = (
    <Button
      size="icon"
      variant="ghost"
      aria-label={t('refresh')}
      title={t('refresh')}
      loading={pending}
      onClick={() => {
        startTransition(() => {
          void verify();
          props.onRefresh();
        });
      }}
    >
      <RefreshCwIcon aria-hidden="true" />
    </Button>
  );
  const warning = changed && (
    <Alert variant="warning" className="mt-2 print:hidden">
      {t('version_changed')}
    </Alert>
  );

  if (section === 'unavailable') {
    return <PlannerUnavailable />;
  }
  if (section === 'detail' && active && view) {
    return (
      <div data-private="" className="wrap-anywhere">
        {warning}
        <PlanDetail
          key={active.id}
          plan={active}
          service={service}
          music={music}
          snapshot={snapshot}
          completion={completion}
          onSchedule={handleSchedule}
          canEdit={props.canEdit}
          canPublish={props.canPublish}
          changed={changed}
          refresh={refresh}
          onVerify={verify}
          getLink={() => props.getMemberLink({ plan: active.id, serviceId: service.selected })}
          onSwitch={() => {
            props.onNavigate({ ...view, serviceId: service.selected, published: canEdit });
          }}
          onPlan={(plan) => {
            props.onNavigate({ ...view, plan, serviceId: undefined });
          }}
          onSave={save}
          onBack={() => {
            props.onNavigate({
              ...view,
              plan: undefined,
              serviceId: undefined,
              published: props.canEdit ? false : view.published,
            });
          }}
        />
      </div>
    );
  }
  return (
    <div data-private="" className="wrap-anywhere">
      <WorkspacePageHeader
        heading={t(templates ? 'templates' : heading)}
        metadata={props.churchName}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {refresh}
            {canEdit && !templates && (
              <CreatePlan initial={view ? initial : undefined} snapshot={snapshot} onSave={save} />
            )}
          </div>
        }
      />
      {warning}
      {section === 'no_published' && (
        <Empty className="py-12">
          <CalendarDaysIcon aria-hidden="true" />
          <h2 className="text-heading-3 text-heading">{t('no_published')}</h2>
        </Empty>
      )}
      {view && section === 'plans' && (
        <PlanList canEdit={canEdit} view={view} snapshot={snapshot} onNavigate={props.onNavigate} />
      )}
      {templates && <Templates templates={templates} types={types} onSave={save} />}
      {section === 'service_types' && (
        <ServiceTypes types={types} canEdit={canEdit} onSave={save} />
      )}
    </div>
  );
}

function Workspace(props: WorkspaceProps) {
  const t = useTranslations('Planner');
  const access = useAccess(props.actions, props.snapshot);
  if (access.status === 'unavailable') {
    return <PlannerUnavailable />;
  }
  const disconnected = access.status === 'disconnected';
  // Hide portals and suspend their focus traps while keeping edits in this keyed workspace.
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
      <Activity mode={disconnected ? 'hidden' : 'visible'}>
        <WorkspaceContent key={props.view?.serviceId} {...props} access={access} />
      </Activity>
    </>
  );
}

function focusPagination(from: number, to: number) {
  const next = document.querySelector<HTMLButtonElement>('#planner-next:enabled');
  const previous = document.querySelector<HTMLButtonElement>('#planner-previous:enabled');
  const button = to > from ? (next ?? previous) : (previous ?? next);
  (button ?? document.querySelector<HTMLSelectElement>('#planner-type'))?.focus();
}

function focusPlan(position: { id: string; top: number } | undefined, id?: string) {
  const row = document.querySelector<HTMLButtonElement>(`#plan-${position?.id ?? id}`);
  const content = row?.closest('[data-slot="workspace-content"]');
  if (position && content) {
    content.scrollTop = position.top;
  }
  (row ?? document.querySelector<HTMLSelectElement>('#planner-type'))?.focus();
}

// Keep list focus across workspace remounts and detail navigation.
export function PlannerWorkspace(props: WorkspaceProps & { workspaceKey: string }) {
  const previous = useRef(props.view);
  const listPosition = useRef<{ id: string; top: number }>(undefined);
  useLayoutEffect(() => {
    const from = previous.current;
    const to = props.view;
    previous.current = to;
    if (!from || !to) {
      return;
    }
    if (from.tab !== to.tab && !to.plan) {
      document.querySelector<HTMLButtonElement>(`[name="planner-${to.tab}"]`)?.focus();
    } else if (from.serviceTypeId !== to.serviceTypeId && !to.plan) {
      document.querySelector<HTMLSelectElement>('#planner-type')?.focus();
    } else if (from.page !== to.page && !to.plan) {
      focusPagination(from.page, to.page);
    } else if (from.plan !== to.plan) {
      if (to.plan) {
        document.querySelector<HTMLButtonElement>('#planner-back')?.focus();
        return;
      }
      focusPlan(listPosition.current, from.plan);
      listPosition.current = undefined;
    }
  }, [props.view]);

  return (
    <Workspace
      key={props.workspaceKey}
      {...props}
      onNavigate={(next) => {
        if (!props.view?.plan && next.plan) {
          const row = document.querySelector(`#plan-${next.plan}`);
          const content = row?.closest('[data-slot="workspace-content"]');
          listPosition.current = { id: next.plan, top: content?.scrollTop ?? 0 };
        }
        props.onNavigate(next);
      }}
    />
  );
}
