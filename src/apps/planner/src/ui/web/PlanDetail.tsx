import { Button } from '@sundae/design-system/components/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { PanelLeftIcon, PaperclipIcon } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'use-intl';
import type {
  LiveTime,
  LiveAudience,
  MusicActions,
  Plan,
  PlannerActions,
  PlannerPanel,
  PlannerSnapshot,
} from '../../contracts';
import { canAssignPosition, staffingOnly } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { matchesReview, publicationReview } from '../../Publication';
import { slotClock } from '../../Schedule';
import { attendsTime } from '../../Volunteers';
import type { AttachmentProps } from './Attachments';
import { AutomaticDialog } from './AutomaticDialog';
import { CompletionDialog } from './CompletionDialog';
import { LivePanel } from './LivePanel';
import { MailingDialog } from './MailingDialog';
import type { Library } from './MediaLibrary';
import { MusicView } from './MusicView';
import { hideCharts } from './OrderDraft';
import { OrderEditor, OrderTools, OrderStatus } from './OrderEditor';
import type { ServiceSelection } from './OrderTimes';
import { ServicePicker, useOrderTimes } from './OrderTimes';
import { defaultColumns, OrderColumns, OrderView } from './OrderView';
import { observePanel } from './PanelLayout';
import { ArchivePlan, PlanHeader } from './PlanHeader';
import { OrderGuard } from './PlannerGuard';
import { PlanNotes, PrintRecipient } from './PlanNotes';
import { PlanRail } from './PlanRail';
import { MemberTools, Review } from './PublicationTools';
import type { TeamFocus } from './Team';
import { ServiceTeam } from './Team';
import { TeamTime, useTeamChange } from './TeamControls';
import { TeamPicker } from './TeamPicker';
import { useOrderEditor } from './useOrderEditor';
import type { Editor } from './useOrderEditor';
import { useTabNavigation } from './useTabNavigation';

function useInformationRail() {
  const [wide, setWide] = useState(false);
  const [modal, setModal] = useState<boolean>();
  const [short, setShort] = useState(false);
  const [desktop, setDesktop] = useState(true);
  const [compact, setCompact] = useState(false);
  const expanded = wide ? desktop : compact;

  function measure(element: HTMLElement) {
    // Measure the row even while the order editor is in a fullscreen dialog.
    return observePanel(element, ({ width, height }) => {
      const rem = Number(getComputedStyle(document.documentElement).fontSize.replace('px', ''));
      setWide(width >= 64 * rem);
      setModal(width < 48 * rem);
      // Budget 12rem for the fields plus room for the heading, feedback and actions.
      setShort(height < 24 * rem);
      element.style.setProperty('--order-panel-height', `${height}px`);
    });
  }

  return {
    measure: (element: HTMLElement | null) => (element ? measure(element) : undefined),
    modal,
    orderModal: short || Boolean(modal),
    expanded,
    handleToggle: () => {
      if (wide) {
        setDesktop(!desktop);
      } else {
        setCompact(!compact);
      }
    },
  };
}

type DetailProps = {
  library?: Library;
  plan: Plan;
  disconnected: boolean;
  service: ServiceSelection;
  panel?: PlannerPanel;
  onPanel: (panel: PlannerPanel, options?: { timeId?: string }) => void;
  positionId?: string;
  itemId?: string;
  songLink?: (arrangementId: string) => string;
  invalidService: boolean;
  onPosition: (positionId?: string) => void;
  onRefresh: () => void;
  previewReschedule?: PlannerActions['previewReschedule'];
  automatic?: PlannerActions['automatic'];
  live?: PlannerActions['live'];
  monitorLink?: (time: LiveTime, display: LiveAudience) => string;
  mailing?: PlannerActions['mailing'];
  candidates?: PlannerActions['candidates'];
  backToOverview: boolean;
  snapshot: PlannerSnapshot;
  music?: MusicActions;
  musicSuspended?: boolean;
  rights: PlannerRights;
  completion?: PlannerActions['completion'];
  onSchedule?: PlannerActions['schedule'];
  changed: boolean;
  getLink: () => string;
  onVerify: () => Promise<boolean>;
  onSwitch: () => void;
  refresh: React.ReactNode;
  onPlan: (id: string) => void;
  onSave: PlannerActions['change'];
  onBack: () => void;
};

function teamSelection(props: DetailProps, viewingDraft: boolean) {
  const { plan, service, positionId } = props;
  const team =
    viewingDraft && props.rights.canViewTeam && props.onSchedule && !plan.archived
      ? props.snapshot.team
      : undefined;
  const entry =
    props.panel === 'teams' && !props.invalidService
      ? team?.positions.find(
          (row) =>
            row.id === positionId &&
            attendsTime(
              { ...row, teamCalls: team.teamCalls },
              plan.times.find((time) => time.id === service.selected),
            ),
        )
      : undefined;
  return { team, entry };
}

function hasMusic(plan: Plan) {
  return !plan.cancelled && !plan.archived && plan.order.items.some((item) => item.kind === 'song');
}

function orderEditorKey(draft: Editor['draft']) {
  return draft?.type === 'item' ? draft.item.id : draft?.type;
}

function pickerKey(props: DetailProps & ReturnType<typeof teamSelection>) {
  const { entry, plan } = props;
  return (
    entry &&
    JSON.stringify([
      entry.id,
      plan.version,
      entry.volunteer?.userId,
      entry.overlap,
      entry.unavailable,
      entry.preferences,
    ])
  );
}

// A print shortcut can arrive while a local timing preview is visible.
function subscribeToPrint(notify: () => void) {
  const media = window.matchMedia('print');
  media.addEventListener('change', notify);
  return () => {
    media.removeEventListener('change', notify);
  };
}

type Panels = DetailProps &
  ReturnType<typeof teamSelection> & {
    editing: boolean;
    notes: (itemId?: string) => React.ReactNode;
    attachments: (itemId?: string) => AttachmentProps;
    editor: Editor;
    restore: React.ReactNode;
    expanded: boolean;
    rail: ReturnType<typeof useInformationRail>;
  };

function OrderPanel(
  props: Panels & {
    times: ReturnType<typeof useOrderTimes>;
    printing: boolean;
    columns: typeof defaultColumns;
  },
) {
  const { editor, times } = props;
  return (
    <TabsContent forceMount value="order" className="data-[state=inactive]:hidden print:block!">
      <OrderStatus editor={editor} onRefresh={props.onRefresh} />
      <OrderView
        notes={props.notes}
        attachments={props.attachments}
        times={times}
        columns={props.columns}
        music={Boolean(props.music)}
        editing={props.printing ? undefined : editor.editing}
        selected={
          !props.printing && editor.draft?.type === 'item' ? editor.draft.item.id : undefined
        }
      />
    </TabsContent>
  );
}

function activePanel(props: Panels) {
  if (props.panel === 'live') {
    return 'live';
  }
  if (props.snapshot.pendingChanges && staffingOnly(props.rights)) {
    return props.team ? 'teams' : 'live';
  }
  if (props.panel === 'teams' && props.team) {
    return 'teams';
  }
  return props.panel === 'music' && hasMusic(props.plan) ? 'music' : 'order';
}

function PlanScheduling(props: Panels) {
  const { plan, team, automatic, rights } = props;
  if (!automatic || !team || team.withdrawOnly || plan.cancelled || plan.archived) {
    return null;
  }
  const positions = team.positions.filter(
    (row) => row.teamId && !row.unlinked && canAssignPosition(rights, row.led),
  );
  return positions.length ? (
    <AutomaticDialog
      action={automatic}
      roles={positions}
      plans={[{ id: plan.id, version: plan.version, date: plan.date, title: plan.title }]}
    />
  ) : null;
}

function PlanMailing(props: Panels) {
  const { plan } = props;
  const teams = new Map<string, string>();
  for (const row of props.team?.positions ?? []) {
    if (row.teamId && row.group && !row.unlinked && (props.rights.canSendRequests || row.led)) {
      teams.set(row.teamId, row.group);
    }
  }
  return (
    props.mailing &&
    !props.team?.withdrawOnly &&
    !plan.cancelled && (
      <MailingDialog
        teams={[...teams].map(([id, name]) => ({ id, name }))}
        actions={props.mailing}
        custom={props.rights.canSendRequests}
        plans={[{ id: plan.id, version: plan.version, date: plan.date, title: plan.title }]}
      />
    )
  );
}

function PanelTabs(props: {
  orderVisible: boolean;
  team?: Panels['team'];
  music: boolean;
  teamsTab: React.Ref<HTMLButtonElement>;
}) {
  const { orderVisible, team, music, teamsTab } = props;
  const t = useTranslations('Planner');
  return (
    <TabsList aria-label={t('plan_panels')}>
      {orderVisible && <TabsTrigger value="order">{t('order_tab')}</TabsTrigger>}
      {team && (
        <TabsTrigger ref={teamsTab} value="teams">
          {t('teams_tab')}
        </TabsTrigger>
      )}
      {music && <TabsTrigger value="music">{t('music_tab')}</TabsTrigger>}
      <TabsTrigger value="live">{t('live_tab')}</TabsTrigger>
    </TabsList>
  );
}

function PlanPanels(props: Panels) {
  const { editor, plan, team, entry } = props;
  const [focus, setFocus] = useState<TeamFocus>();
  const save = useTeamChange(props);
  const staffing = team && {
    plan,
    team,
    save,
    lookup: props.candidates,
    rights: props.rights,
    onRefresh: props.onRefresh,
  };
  const music = hasMusic(plan);
  const printing = useSyncExternalStore(
    subscribeToPrint,
    () => window.matchMedia('print').matches,
    () => false,
  );
  const times = useOrderTimes(printing ? plan : editor.preview, {
    selected: props.service.selected,
    onSelect: (serviceId) => {
      editor.leave(() => {
        props.service.onSelect(serviceId);
      });
    },
  });
  const { current } = times;
  const { onSelect: handleService } = props.service;

  const handlePanel = useTabNavigation(['order', 'teams', 'music', 'live'] as const, (next) => {
    editor.leave(() => {
      props.onPanel(next);
    });
  });
  const [columns, setColumns] = useState(defaultColumns);
  const teamsTab = useRef<HTMLButtonElement>(null);
  const panel = activePanel(props);
  const orderVisible = !props.snapshot.pendingChanges || !staffingOnly(props.rights);
  return (
    <div
      ref={props.rail.measure}
      className="flex min-w-0 flex-col gap-4 data-[picker=true]:flex-row @5xl/plan:flex-row print:block"
      data-picker={Boolean(entry ?? editor.draft)}
    >
      <PlanRail
        plan={plan}
        attachments={props.attachments()}
        expanded={props.expanded}
        team={team}
        teamsActive={panel === 'teams'}
        serviceId={props.service.selected}
        music={Boolean(props.music)}
        onTeams={(group, timeId) => {
          editor.leave(() => {
            props.onPanel('teams', { timeId });
            if (group === undefined) {
              requestAnimationFrame(() => {
                teamsTab.current?.focus();
              });
            } else {
              setFocus({ group });
            }
          });
        }}
      />
      <Tabs
        className="min-w-0 flex-1 gap-1 print:block"
        value={panel}
        onValueChange={handlePanel}
        activationMode={editor.dirty ? 'manual' : 'automatic'}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 print:hidden">
          <PanelTabs orderVisible={orderVisible} team={team} music={music} teamsTab={teamsTab} />
          {panel === 'teams' && (
            <div className="ms-auto min-w-0">
              <TeamTime
                filter
                plan={plan}
                value={props.service.selected}
                onChange={handleService}
              />
            </div>
          )}
          {panel === 'order' && (
            <div className="ms-auto flex min-w-0 flex-wrap gap-2">
              <OrderColumns columns={columns} onChange={setColumns} />
              {props.editing && !plan.archived && (
                <OrderTools editor={editor} plan={plan} music={props.music} />
              )}
            </div>
          )}
        </div>
        {orderVisible && (
          <OrderPanel {...props} columns={columns} times={times} printing={printing} />
        )}
        {staffing && (
          <TabsContent value="teams" className="print:hidden">
            <div className="flex flex-wrap gap-2">
              <PlanScheduling {...props} />
              <PlanMailing {...props} />
            </div>
            <ServiceTeam
              {...staffing}
              serviceId={props.service.selected}
              selected={entry}
              missing={Boolean(props.positionId && !entry)}
              focus={focus}
              onSelect={props.onPosition}
            />
          </TabsContent>
        )}
        <TabsContent value="live" className="print:hidden">
          <LivePanel
            actions={props.live}
            times={props.snapshot.liveTimes}
            selected={props.service.selected}
            onSelect={handleService}
            monitorLink={props.monitorLink}
          />
        </TabsContent>
        {music && current && (
          <TabsContent value="music" className="grid gap-3 print:hidden">
            <ServicePicker times={times} className="w-fit" />
            <MusicView
              key={`${plan.version}.${Boolean(props.music)}`}
              music={props.music}
              changed={props.changed}
              service={current.slot}
              items={times.items.flatMap((item) => {
                const offset = current.offsets.get(item.id);
                return offset === undefined
                  ? []
                  : [{ item, time: times.clock(current.slot, offset) }];
              })}
            />
          </TabsContent>
        )}
      </Tabs>
      {props.rail.modal !== undefined && (
        <OrderEditor
          key={orderEditorKey(editor.draft)}
          editor={editor}
          restore={props.restore}
          plan={plan}
          times={times}
          music={props.music}
          songLink={props.songLink}
          members={props.music ? props.snapshot.musicians : undefined}
          leaders={props.snapshot.leaders}
          modal={props.rail.orderModal}
          onRefresh={props.onRefresh}
        />
      )}
      {staffing && entry && props.rail.modal !== undefined && (
        <TeamPicker
          key={pickerKey(props)}
          {...staffing}
          entry={entry}
          modal={props.rail.modal}
          onVerify={props.onVerify}
          onClose={() => {
            props.onPosition();
            requestAnimationFrame(() => {
              const row = document.querySelector<HTMLElement>(
                `#planner-position-${CSS.escape(entry.id)}`,
              );
              (row ?? teamsTab.current)?.focus();
            });
          }}
        />
      )}
    </div>
  );
}

function visiblePlan(props: DetailProps) {
  const music =
    props.plan.cancelled || props.plan.archived || props.plan.order.chartDetailsHidden
      ? undefined
      : props.music;
  const plan = music ? props.plan : { ...props.plan, order: hideCharts(props.plan.order) };
  return { plan, music };
}

function usePublicationPreview(props: DetailProps) {
  const review = publicationReview(props.snapshot);
  const initial = props.panel === 'review' && props.rights.canPublish;
  const [preview, setPreview] = useState<typeof review>(initial ? review : null);
  // A refresh or a service switch can replace the draft while confirmation is open.
  if (preview && !matchesReview(review, preview)) {
    setPreview(null);
  }
  return { preview, review, setPreview };
}

function ServiceReports(props: DetailProps) {
  const { completion } = props;
  if (!completion) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      {props.plan.times.map((slot) => {
        const report = props.snapshot.completions?.find((row) => row.serviceId === slot.id);
        return (
          report && (
            <CompletionDialog
              key={slot.id}
              time={slotClock(slot, props.plan.date)}
              serviceId={slot.id}
              completed={report.completed}
              members={props.snapshot.musicians}
              actions={completion}
              music={props.music}
            />
          )
        );
      })}
    </div>
  );
}

function planAttachments(
  props: DetailProps,
  options: { draft: boolean; viewingDraft: boolean; editor: Editor },
) {
  const { plan, rights } = props;
  const files = Map.groupBy(props.snapshot.attachments ?? [], (file) => file.itemId);
  const canAttach =
    options.viewingDraft &&
    !options.editor.draft &&
    !options.editor.pending &&
    !plan.archived &&
    !plan.cancelled;
  function attachments(itemId?: string): AttachmentProps {
    const editable = itemId ? rights.canEditOrder : rights.canEditDetails;
    return {
      draft: options.draft,
      actions: canAttach && editable ? props.library : undefined,
      target: { type: 'plan', id: plan.id, version: plan.version, itemId },
      files: files.get(itemId),
      choices: props.snapshot.mediaChoices,
    };
  }
  return attachments;
}

function PlanInformationButton(props: {
  count?: number;
  expanded: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations('Planner');
  return (
    <Button
      size={props.count ? 'default' : 'icon'}
      className="gap-1 px-1"
      variant="ghost"
      disabled={props.disabled}
      aria-expanded={props.expanded}
      aria-label={t('plan_information')}
      aria-description={props.count ? `${t('media_attachments')} · ${props.count}` : undefined}
      title={t('plan_information')}
      aria-controls="plan-information"
      onClick={props.onToggle}
    >
      <PanelLeftIcon aria-hidden="true" />
      {props.count && (
        <>
          <PaperclipIcon aria-hidden="true" />
          {props.count}
        </>
      )}
    </Button>
  );
}

export function PlanDetail(props: DetailProps) {
  const { plan, music } = visiblePlan(props);
  const { publication, pendingChanges } = props.snapshot;
  const draft = Boolean(pendingChanges);
  const { preview, review, setPreview } = usePublicationPreview(props);
  const rail = useInformationRail();
  const { rights } = props;
  const viewingDraft = draft && !preview;
  const editing = viewingDraft && rights.canEditOrder;
  const canChangeStatus = rights.canChangeStatus && (!publication || rights.canPublish);
  const selection = teamSelection(props, viewingDraft);
  const editor = useOrderEditor({
    plan,
    canEdit: editing,
    music: Boolean(music ?? props.musicSuspended),
    leaders: props.snapshot.leaders,
    members: music ? props.snapshot.musicians : undefined,
    modal: rail.orderModal,
    itemId: props.itemId,
    invalidService: props.invalidService,
    serviceId: props.service.selected,
    onSave: props.onSave,
  });
  const [printFor, setPrintFor] = useState('everyone');
  function notes(itemId?: string) {
    return (
      <PlanNotes
        snapshot={props.snapshot}
        rights={rights}
        itemId={itemId}
        printFor={printFor}
        preview={Boolean(preview)}
        onSave={viewingDraft && !editor.draft && !editor.pending ? props.onSave : undefined}
      />
    );
  }
  const railDisabled = Boolean(selection.entry ?? editor.draft);
  const expanded = rail.expanded && !railDisabled;
  const attachments = planAttachments(props, { draft, viewingDraft, editor });
  const detail = (
    <article
      data-order-editor=""
      data-unsaved={editor.dirty || editor.pending}
      className="@container/plan grid min-w-0 gap-3 pb-6 print:block print:space-y-2 print:pb-0 print:text-black"
    >
      <style>{`@media print {
        [data-slot="dialog-content"], [data-slot="dialog-overlay"], [data-slot="popover-content"],
        [data-slot="dropdown-menu-content"] { display: none !important }
        [data-slot="workspace-content"] article * { color: black !important }
        [data-slot="workspace-content"] article [data-slot="badge"] { border: 1px solid }
      }`}</style>
      <PlanHeader
        previewReschedule={props.previewReschedule}
        plan={plan}
        snapshot={props.snapshot}
        preview={Boolean(preview)}
        rights={rights}
        canChangeStatus={canChangeStatus}
        controls={
          <>
            <PlanInformationButton
              count={attachments().files?.length}
              expanded={expanded}
              disabled={railDisabled}
              onToggle={rail.handleToggle}
            />
            <PrintRecipient
              notes={props.snapshot.extraNotes}
              value={printFor}
              onChange={setPrintFor}
            />
            {props.refresh}
          </>
        }
        onSave={props.onSave}
        backToOverview={props.backToOverview}
        leave={editor.leave}
        onBack={() => {
          editor.leave(props.onBack);
        }}
        onPlan={(id) => {
          editor.leave(() => {
            props.onPlan(id);
          });
        }}
        onSwitch={props.onSwitch}
        onVerify={props.onVerify}
        onPreview={() => {
          editor.leave(() => {
            setPreview(review);
            requestAnimationFrame(() => {
              document.querySelector<HTMLElement>('#planner-review')?.focus();
            });
          });
        }}
      />
      {preview && pendingChanges && (
        <Review
          review={preview}
          changes={pendingChanges}
          canPublish={rights.canPublish}
          needsSongsAccess={Boolean(props.snapshot.requiresSongsToPublish && !music)}
          onSave={props.onSave}
          onClose={() => {
            setPreview(null);
            if (props.panel === 'review') {
              props.onPanel('order');
            }
            requestAnimationFrame(() => {
              document.querySelector<HTMLButtonElement>('#planner-preview')?.focus();
            });
          }}
        />
      )}
      {!draft && publication && (
        <MemberTools
          plan={plan}
          publication={publication}
          getLink={props.getLink}
          onVerify={props.onVerify}
          onEdit={rights.canViewDrafts ? props.onSwitch : undefined}
        />
      )}
      {!draft && rights.canReport && <ServiceReports {...props} />}
      {notes()}
      <PlanPanels
        {...props}
        {...selection}
        notes={notes}
        attachments={attachments}
        editor={editor}
        restore={canChangeStatus && <ArchivePlan plan={plan} onSave={props.onSave} />}
        plan={plan}
        music={music}
        rail={rail}
        editing={editing}
        expanded={expanded}
      />
    </article>
  );
  return (
    <OrderGuard editor={editor} disconnected={props.disconnected}>
      {detail}
    </OrderGuard>
  );
}
