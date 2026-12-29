import { Button } from '@sundae/design-system/components/button';
import { ArrowRightIcon, SendIcon, UserRoundSearchIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { PlannerView, PlanSummary } from '../../contracts';
import { mayAssign } from '../../permissions';
import type { PlannerRights } from '../../permissions';

export type OpenPlan = (target?: Pick<PlannerView, 'panel' | 'positionId' | 'serviceId'>) => void;

function Task(props: {
  icon: React.ReactNode;
  label: string;
  context: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <li>
      <Button
        variant="ghost"
        data-preserve-workspace-scroll=""
        className="grid w-full grid-cols-[auto_1fr] items-center justify-start gap-x-4 gap-y-1 px-2 py-2 text-start text-body-sm font-normal text-foreground @xl/plans:grid-cols-[auto_1.25fr_1fr_0.65fr] @4xl/plans:text-body-md"
        onClick={props.onClick}
      >
        {props.icon}
        <span className="font-semibold text-heading">{props.label}</span>
        <span className="col-start-2 text-subtle-foreground @xl/plans:col-auto">
          {props.context}
        </span>
        <span className="col-start-2 flex items-center gap-1.5 font-semibold text-primary @xl/plans:col-auto @xl/plans:justify-self-end">
          {props.action}
          <ArrowRightIcon aria-hidden="true" />
        </span>
      </Button>
    </li>
  );
}

export function AgendaTasks(props: {
  plan: PlanSummary;
  service: string;
  rights: PlannerRights;
  open: OpenPlan;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, rights, open } = props;
  const [expanded, setExpanded] = useState(false);
  const staffing = rights.canViewTeam && plan.nextService?.staffing;
  const vacancies = staffing && mayAssign(rights) ? staffing.vacancies : [];
  const requests =
    staffing && (rights.canSendRequests || rights.canRequestLed) && staffing.requests;
  if (!vacancies.length && !requests) {
    return null;
  }
  return (
    <ul className="divide-y divide-border" aria-label={t('needs_attention')}>
      {vacancies.slice(0, expanded ? undefined : 3).map((row) => (
        <Task
          key={row.id}
          icon={<UserRoundSearchIcon aria-hidden="true" className="size-5" />}
          label={t('needs_volunteer', { name: row.name })}
          context={[row.group, format.list(row.services)].filter(Boolean).join(' · ')}
          action={t('find_volunteer')}
          onClick={() => {
            open({ panel: 'teams', positionId: row.id, serviceId: row.serviceId });
          }}
        />
      ))}
      {vacancies.length > 3 && (
        <li>
          <Button
            variant="link"
            aria-expanded={expanded}
            onClick={() => {
              setExpanded(!expanded);
            }}
          >
            {expanded ? t('fewer_positions') : t('more_positions', { count: vacancies.length - 3 })}
          </Button>
        </li>
      )}
      {requests && (
        <Task
          icon={<SendIcon aria-hidden="true" className="size-5" />}
          label={t('requests_ready', { count: requests.count })}
          context={requests.group ?? props.service}
          action={t('review_requests')}
          onClick={() => {
            open({ panel: 'teams', positionId: requests.positionId });
          }}
        />
      )}
    </ul>
  );
}
