import type { PlanSummary, PlanTime, ServiceStaffing } from '../../contracts';
import { canAssignPosition, canSendForPosition } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { slotClock } from '../../Schedule';
import { appliesToService } from '../../Volunteers';
import { ministries, staffingAccess } from './Ministries';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, roster } from './Volunteers';

function summarize(
  vacancies: ServiceStaffing['vacancies'],
  requests: PositionRow[],
): ServiceStaffing | undefined {
  const [first] = requests;
  if (!first && !vacancies.length) {
    return undefined;
  }
  return {
    vacancies,
    requests: first && {
      count: requests.length,
      group: requests.every((row) => row.group === first.group)
        ? (first.group ?? undefined)
        : undefined,
      positionId: requests.length === 1 ? first.id : undefined,
    },
  };
}

// Limit shortcuts to remaining services and the actions available in the team panel.
export async function serviceStaffing(
  scope: ChurchScope & { rights: PlannerRights; coordinatorId: string },
  options: { plan: PlanSummary; services: PlanTime[]; positions: PositionRow[] },
): Promise<ServiceStaffing | undefined> {
  const { coordinatorId, rights } = scope;
  const { plan, services, positions } = options;
  const targets = positions.filter((row) =>
    services.some((slot) => appliesToService(row, slot.id)),
  );
  if (!targets.length) {
    return undefined;
  }
  const accounts = await roster(scope, [
    coordinatorId,
    ...targets.flatMap((row) => (row.userId ? [row.userId] : [])),
  ]);
  const actor = accounts.get(coordinatorId);
  if (!actor?.rights.canViewTeam) {
    return undefined;
  }
  const ids = targets.flatMap((row) => (row.teamId ? [row.teamId] : []));
  const teams = await ministries({ ...scope, accounts, ids });
  const vacancies: ServiceStaffing['vacancies'] = [];
  const requests: PositionRow[] = [];
  for (const target of targets) {
    const member = assignee(target, accounts);
    if (member && (target.status === 'accepted' || target.status === 'pending')) {
      continue;
    }
    const access = staffingAccess({
      teams,
      userId: coordinatorId,
      serviceTypeId: plan.serviceTypeId,
      target,
    });
    if (access.unlinked) {
      continue;
    }
    const { led } = access;
    if (member && target.status === 'assigned') {
      if (
        access.eligible(member.userId) &&
        canSendForPosition(rights, led) &&
        canSendForPosition(actor.rights, led)
      ) {
        requests.push(target);
      }
    } else if (canAssignPosition(rights, led) && canAssignPosition(actor.rights, led)) {
      const times = services.filter((slot) => appliesToService(target, slot.id));
      vacancies.push({
        id: target.id,
        name: target.name,
        group: target.group ?? undefined,
        services: times.map((slot) => slotClock(slot, plan.date)),
        serviceId: times.length === 1 ? times[0]?.id : undefined,
      });
    }
  }
  return summarize(vacancies, requests);
}
