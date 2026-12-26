import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Timeline, TimelineItem } from '@sundae/design-system/components/timeline';
import { cn } from '@sundae/design-system/lib/utils';
import { ChevronDownIcon, PaperclipIcon, UsersIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Plan, Team } from '../../contracts';
import { safeResource } from '../../Order';
import { chronological, dateAtOffset, slotClock } from '../../Schedule';
import { attendsTime } from '../../Volunteers';
import type { AttachmentProps } from './Attachments';
import { Attachments } from './Attachments';
import { Resources } from './MusicFields';
import { staffing, teamGroups } from './TeamControls';

function RailSection(props: {
  title: string;
  children: React.ReactNode;
  collapsed?: boolean;
  screenOnly?: boolean;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(!props.collapsed);
  return (
    <section className={cn('py-2 first:pt-0 print:py-0.5', props.screenOnly && 'print:hidden')}>
      <h2 className="print:break-after-avoid">
        <Button
          className="w-full justify-start gap-2 px-0 text-start text-heading-3 text-heading print:hidden"
          variant="ghost"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          <ChevronDownIcon className={expanded ? undefined : '-rotate-90'} aria-hidden="true" />
          {props.title}
        </Button>
        <span className="hidden text-label print:block">{props.title}</span>
      </h2>
      <div id={id} className={cn('py-1 print:block print:py-0', !expanded && 'hidden')}>
        {props.children}
      </div>
    </section>
  );
}

function Schedule(props: { plan: Plan; team?: Team; onTime: (id: string) => void }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan } = props;
  return (
    <RailSection title={t('times')}>
      <Timeline className="ms-2 border-solid print:ms-0 print:flex print:flex-wrap print:gap-x-4 print:border-0">
        {chronological(plan.times).map((slot) => {
          const date = dateAtOffset(plan.date, slot.dayOffset);
          const service = slot.kind === 'service';
          const group = props.team;
          const coverage =
            group &&
            staffing(
              group.positions.filter((row) =>
                attendsTime({ ...row, teamCalls: group.teamCalls }, slot),
              ),
            );
          return (
            <TimelineItem
              key={slot.id}
              highlighted={service}
              className={cn(
                'flex-wrap gap-y-0 py-1.5 print:min-h-0 print:break-inside-avoid print:py-0 print:ps-0 print:before:hidden',
                service && 'font-semibold text-primary [&>time]:text-primary',
              )}
            >
              <time dateTime={`${date}T${slot.time}`}>{slot.time}</time>
              <span>
                {t(slot.kind)}
                {slot.label && ` · ${slot.label}`}
              </span>
              {slot.optIn && (
                <span className="text-caption text-subtle-foreground">{t('call_selected')}</span>
              )}
              {coverage && (
                <Button
                  variant="link"
                  className="px-0 text-caption print:hidden"
                  aria-label={[
                    t('teams_tab'),
                    t(slot.kind),
                    slotClock(slot, plan.date),
                    slot.label,
                    t('coverage_count', coverage),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onClick={() => {
                    props.onTime(slot.id);
                  }}
                >
                  {t('coverage_count', coverage)}
                </Button>
              )}
              {slot.dayOffset !== 0 && (
                <span className="text-caption text-subtle-foreground">
                  {format.dateTime(new Date(date), { dateStyle: 'medium', timeZone: 'UTC' })}
                </span>
              )}
            </TimelineItem>
          );
        })}
      </Timeline>
      <p className="mt-1 text-caption text-subtle-foreground">
        {plan.timezone.replaceAll('_', ' ')}
      </p>
    </RailSection>
  );
}

function Coverage(props: {
  team: Team;
  showGroups: boolean;
  onTeams: (group?: string | null) => void;
}) {
  const t = useTranslations('Planner');
  const { positions } = props.team;
  const { count, total, open } = staffing(positions);
  const groups = props.showGroups ? [...teamGroups(positions)] : [];
  return (
    <RailSection title={t('teams_tab')} screenOnly>
      <Button
        className="w-full flex-wrap justify-start gap-2 px-1 text-start"
        variant="ghost"
        onClick={() => {
          props.onTeams();
        }}
      >
        <UsersIcon aria-hidden="true" />
        {total ? t('confirmed', { count, total }) : t('no_positions')}
        {open > 0 && <Badge variant="warning">{t('open_count', { count: open })}</Badge>}
      </Button>
      {groups.map(([group, entries]) => {
        const coverage = staffing(entries);
        return (
          <Button
            key={group ?? ''}
            className="w-full flex-wrap justify-start gap-2 px-1 text-start"
            variant="ghost"
            onClick={() => {
              props.onTeams(group);
            }}
          >
            <UsersIcon aria-hidden="true" />
            <span className="min-w-0 flex-1">
              {entries[0]?.group ?? t('ungrouped')}
              {entries[0]?.teamId && ` · ${t('ministry')}`}
            </span>
            <span aria-hidden="true" data-numeric>
              {coverage.count}/{coverage.total}
            </span>
            <span className="sr-only">{t('coverage_count', coverage)}</span>
            {coverage.open > 0 && (
              <Badge variant="warning">{t('open_count', { count: coverage.open })}</Badge>
            )}
          </Button>
        );
      })}
    </RailSection>
  );
}

export function PlanRail(props: {
  plan: Plan;
  attachments: AttachmentProps;
  expanded: boolean;
  team?: Team;
  teamsActive: boolean;
  serviceId?: string;
  onTeams: (group?: string | null, timeId?: string) => void;
  music: boolean;
}) {
  const { plan, team } = props;
  const t = useTranslations('Planner');
  const details = (
    ['venue', 'series', 'season', 'theme', 'speaker', 'worshipLeader', 'scripture'] as const
  ).filter((field) => plan[field]);
  const resources = props.music
    ? plan.order.items.filter(
        (item) => safeResource(item.resource ?? '') || safeResource(item.recording ?? ''),
      )
    : [];
  return (
    <aside
      id="plan-information"
      aria-label={t('plan_information')}
      className={cn(
        'min-w-0 divide-y divide-border border-b border-border text-body-sm @5xl/plan:w-1/5 @5xl/plan:shrink-0 @5xl/plan:border-e @5xl/plan:border-b-0 @5xl/plan:pe-4 print:block print:w-full! print:divide-y-0 print:border-0',
        !props.expanded && 'hidden',
      )}
    >
      <Schedule
        plan={plan}
        team={plan.cancelled ? undefined : team}
        onTime={(id) => {
          props.onTeams(undefined, id);
        }}
      />
      {team && !plan.cancelled && (!props.teamsActive || props.serviceId) && (
        <Coverage team={team} showGroups={!props.teamsActive} onTeams={props.onTeams} />
      )}
      {plan.notes && (
        <RailSection title={t('plan_notes')}>
          <p className="whitespace-pre-wrap">{plan.notes}</p>
        </RailSection>
      )}
      {(Boolean(props.attachments.actions) || Boolean(props.attachments.files?.length)) && (
        <RailSection title={t('media_attachments')} screenOnly>
          <Attachments {...props.attachments} />
        </RailSection>
      )}
      {resources.length > 0 && (
        <RailSection title={t('resources')} collapsed screenOnly>
          <ul className="grid gap-3">
            {resources.map((item) => (
              <li key={item.id}>
                <span className="flex items-center gap-1 text-label">
                  <PaperclipIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  {item.title}
                </span>
                <Resources item={item} />
              </li>
            ))}
          </ul>
        </RailSection>
      )}
      {details.length > 0 && (
        <RailSection title={t('plan_details')} collapsed>
          <dl className="grid gap-2 print:flex print:flex-wrap print:gap-x-4">
            {details.map((field) => (
              <div key={field} className="print:break-inside-avoid">
                <dt className="text-caption-bold text-subtle-foreground">{t(field)}</dt>
                <dd className="whitespace-pre-wrap">{plan[field]}</dd>
              </div>
            ))}
          </dl>
        </RailSection>
      )}
    </aside>
  );
}
