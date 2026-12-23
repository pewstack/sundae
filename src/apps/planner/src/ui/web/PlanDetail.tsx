import { Button } from '@sundae/design-system/components/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { PanelLeftIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  MusicActions,
  Plan,
  PlannerActions,
  PlannerPanel,
  PlannerSnapshot,
} from '../../contracts';
import { CompletionDialog } from './CompletionDialog';
import { ImportCollection } from './MusicDialog';
import { MusicView } from './MusicView';
import { OrderEditor } from './OrderEditor';
import type { ServiceSelection } from './OrderTimes';
import { ServicePicker, useOrderTimes } from './OrderTimes';
import { defaultColumns, OrderColumns, OrderView } from './OrderView';
import { PlanHeader } from './PlanHeader';
import { PlanRail } from './PlanRail';
import { MemberTools, Review } from './PublicationTools';
import type { TeamFocus } from './Team';
import { ServiceTeam } from './Team';
import { TeamTime, useTeamChange } from './TeamControls';
import { TeamPicker } from './TeamPicker';
import { useTabNavigation } from './useTabNavigation';

function useInformationRail() {
  const [wide, setWide] = useState(false);
  const [modal, setModal] = useState<boolean>();
  const [desktop, setDesktop] = useState(true);
  const [compact, setCompact] = useState(false);
  const expanded = wide ? desktop : compact;

  function measure(element: HTMLElement) {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        const rem = Number(getComputedStyle(document.documentElement).fontSize.replace('px', ''));
        setWide(entry.contentRect.width >= 64 * rem);
        setModal(entry.contentRect.width < 48 * rem);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }

  return {
    measure,
    modal,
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
  plan: Plan;
  service: ServiceSelection;
  panel?: PlannerPanel;
  onPanel: (panel: PlannerPanel, options?: { allTimes: boolean }) => void;
  positionId?: string;
  invalidService: boolean;
  onPosition: (positionId?: string) => void;
  onRefresh: () => void;
  candidates?: PlannerActions['candidates'];
  backToOverview: boolean;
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
  refresh: React.ReactNode;
  onPlan: (id: string) => void;
  onSave: PlannerActions['change'];
  onBack: () => void;
};

function teamSelection(props: DetailProps, editing: boolean) {
  const { plan, service, positionId } = props;
  const team = editing && props.onSchedule && !plan.archived ? props.snapshot.team : undefined;
  const entry =
    props.panel === 'teams' && !props.invalidService
      ? team?.positions.find(
          (row) =>
            row.id === positionId &&
            (!service.selected || !row.serviceId || row.serviceId === service.selected),
        )
      : undefined;
  return { team, entry };
}

function hasMusic(plan: Plan) {
  return !plan.cancelled && !plan.archived && plan.order.items.some((item) => item.kind === 'song');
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
    ])
  );
}

function PlanPanels(
  props: DetailProps &
    ReturnType<typeof teamSelection> & {
      editing: boolean;
      expanded: boolean;
      modal?: boolean;
    },
) {
  const t = useTranslations('Planner');
  const { editing, plan, team, entry } = props;
  const [focus, setFocus] = useState<TeamFocus>();
  const save = useTeamChange(props);
  const staffing = team && { plan, team, save, onRefresh: props.onRefresh };
  const music = hasMusic(plan);
  const times = useOrderTimes(plan, props.service);
  const { current } = times;
  const { onSelect: handleService } = props.service;
  const selected = props.panel;
  const handlePanel = useTabNavigation(['order', 'teams', 'music'], props.onPanel);
  const [columns, setColumns] = useState(defaultColumns);
  const teamsTab = useRef<HTMLButtonElement>(null);
  const panel =
    (selected === 'teams' && team) || (selected === 'music' && music) ? selected : 'order';
  return (
    <div
      className="flex min-w-0 flex-col gap-4 data-[picker=true]:flex-row @5xl/plan:flex-row print:block"
      data-picker={Boolean(entry)}
    >
      <PlanRail
        plan={plan}
        expanded={props.expanded}
        team={team}
        music={Boolean(props.music)}
        onTeams={(group) => {
          if (group === undefined) {
            handlePanel('teams');
            teamsTab.current?.focus();
          } else {
            setFocus({ group });
            props.onPanel('teams', { allTimes: true });
          }
        }}
      />
      <Tabs className="min-w-0 flex-1 gap-1 print:block" value={panel} onValueChange={handlePanel}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 print:hidden">
          <TabsList aria-label={t('plan_panels')}>
            <TabsTrigger value="order">{t('order_tab')}</TabsTrigger>
            {team && (
              <TabsTrigger ref={teamsTab} value="teams">
                {t('teams_tab')}
              </TabsTrigger>
            )}
            {music && <TabsTrigger value="music">{t('music_tab')}</TabsTrigger>}
          </TabsList>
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
              {editing && !plan.archived && (
                <>
                  {props.music && (
                    <ImportCollection plan={plan} music={props.music} onSave={props.onSave} />
                  )}
                  <OrderEditor
                    members={props.snapshot.musicians}
                    leaders={props.snapshot.leaders}
                    service={props.service}
                    plan={plan}
                    music={props.music}
                    onSave={props.onSave}
                  />
                </>
              )}
            </div>
          )}
        </div>
        <TabsContent forceMount value="order" className="data-[state=inactive]:hidden print:block!">
          <OrderView times={times} columns={columns} music={Boolean(props.music)} />
        </TabsContent>
        {staffing && (
          <TabsContent value="teams" className="print:hidden">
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
      {staffing && entry && props.modal !== undefined && (
        <TeamPicker
          key={pickerKey(props)}
          {...staffing}
          entry={entry}
          modal={props.modal}
          lookup={props.candidates}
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

export function PlanDetail(props: DetailProps) {
  const t = useTranslations('Planner');
  const { plan } = props;
  const [preview, setPreview] = useState(false);
  const { types, publication, pendingChanges } = props.snapshot;
  const type = types.find((entry) => entry.id === plan.serviceTypeId);
  const draft = Boolean(pendingChanges);
  const rail = useInformationRail();
  const editing = draft && props.canEdit && !preview;
  const selection = teamSelection(props, editing);
  const expanded = rail.expanded && !selection.entry;
  return (
    <article
      ref={rail.measure}
      className="@container/plan grid min-w-0 gap-3 pb-6 print:block print:space-y-2 print:pb-0 print:text-black"
    >
      <style>{`@media print {
        [data-slot="dialog-content"], [data-slot="dialog-overlay"], [data-slot="popover-content"],
        [data-slot="dropdown-menu-content"] { display: none !important }
        [data-slot="workspace-content"] article * { color: black !important }
        [data-slot="workspace-content"] article [data-slot="badge"] { border: 1px solid }
      }`}</style>
      <PlanHeader
        plan={plan}
        snapshot={props.snapshot}
        preview={preview}
        canPublish={props.canPublish}
        controls={
          <>
            <Button
              size="icon"
              variant="ghost"
              disabled={Boolean(selection.entry)}
              aria-expanded={expanded}
              aria-label={t('plan_information')}
              title={t('plan_information')}
              aria-controls="plan-information"
              onClick={rail.handleToggle}
            >
              <PanelLeftIcon aria-hidden="true" />
            </Button>
            {props.refresh}
          </>
        }
        onSave={props.onSave}
        backToOverview={props.backToOverview}
        onBack={props.onBack}
        onPlan={props.onPlan}
        onSwitch={props.onSwitch}
        onVerify={props.onVerify}
        onPreview={() => {
          setPreview(true);
          requestAnimationFrame(() => {
            document.querySelector<HTMLElement>('#planner-review')?.focus();
          });
        }}
      />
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
          onEdit={props.canEdit ? props.onSwitch : undefined}
        />
      )}
      {!draft && props.canPublish && props.completion && (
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
      <PlanPanels
        {...props}
        {...selection}
        modal={rail.modal}
        editing={editing}
        expanded={expanded}
      />
    </article>
  );
}
