import type { Database } from '@sundae/libs/db';
import { and, eq, sql } from 'drizzle-orm';
import type { MatrixReview, MatrixSelection, PlannerResult } from '../../contracts';
import { chronological } from '../../Schedule';
import { approvalSchema, matrixSchema } from '../../validations';
import { plannerPositionTable as position } from '../index';
import type { StaffingContext } from './AutomaticSchedule';
import { advance, permitted, staffingContext } from './AutomaticSchedule';
import { coverageDuty } from './Coverage';
import { digest } from './Digest';
import { identity } from './Notices';
import type { Account } from './Notices';
import { lineupTeam, loadLineup } from './Presets';
import { opening, ranking } from './RankVolunteers';
import type { Opening } from './RankVolunteers';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, lockVolunteers, vacant } from './Volunteers';

type Draft = StaffingContext['drafts'] extends Map<string, infer T> ? T : never;
type Target = { draft: Draft; role: string; row?: PositionRow; person?: Account };
type Selection = { source?: PositionRow; targets: Target[] };

function cellTargets(
  context: StaffingContext,
  input: Extract<MatrixSelection, { type: 'cell' }>,
): Selection | PlannerResult {
  const { positions, drafts, data } = context;
  const row = positions.find((entry) => entry.id === input.positionId);
  const draft = row && drafts.get(row.planId);
  if (!row || !draft || drafts.size !== (input.sourceId ? 2 : 1)) {
    return 'conflict';
  }
  if (!permitted(context, row)) {
    return 'unavailable';
  }
  if (!vacant(row)) {
    return 'schedule_locked';
  }
  const role = [row.group, row.name, row.seat].filter(Boolean).join(' · ');
  if (!input.sourceId) {
    return { targets: [{ draft, row, role }] };
  }
  const source = positions.find((entry) => entry.id === input.sourceId);
  const origin = source && drafts.get(source.planId);
  if (
    !source ||
    !origin ||
    origin.id === draft.id ||
    !coverageDuty({ draft: origin, row: source, now: Date.now() })
  ) {
    return 'conflict';
  }
  if (!permitted(context, source)) {
    return 'unavailable';
  }
  const person = assignee(source, data.accounts);
  if (source.status !== 'assigned' || source.requestId || source.respondedAt || !person) {
    return 'schedule_locked';
  }
  return { source, targets: [{ draft, row, role, person }] };
}

async function lineupTargets(
  scope: ChurchScope,
  options: {
    context: StaffingContext;
    id: string;
    write: boolean;
  },
): Promise<Selection | PlannerResult> {
  const { context, id, write } = options;
  const { actor, data, positions, drafts } = context;
  const lineup = await loadLineup(scope, { actor, id, write });
  const team =
    lineup &&
    lineupTeam({ ...data, actor, teamId: lineup.teamId, serviceTypeId: lineup.serviceTypeId });
  if (!lineup || !team) {
    return 'unavailable';
  }
  const ordered = [...drafts.values()].toSorted((a, b) => a.date.localeCompare(b.date));
  if (
    ordered.some((draft) => draft.serviceTypeId !== team.serviceTypeId) ||
    team.roles.reduce((count, role) => count + role.needed, 0) !== lineup.seats.length
  ) {
    return 'conflict';
  }
  const byPlan = Map.groupBy(
    positions.filter((row) => row.teamId === team.teamId),
    (row) => row.planId,
  );
  const targets: Target[] = [];
  for (const draft of ordered) {
    for (const entry of lineup.seats) {
      const role = team.roles.find((item) => item.id === entry.positionId);
      const person = assignee(entry, data.accounts);
      if (!role || entry.seat > role.needed || !person || !role.eligible.includes(person.userId)) {
        return 'conflict';
      }
      const matches = byPlan
        .get(draft.id)
        ?.filter((row) => row.teamPositionId === role.id && row.seat === entry.seat);
      targets.push({
        draft,
        role: [team.name, role.name, entry.seat].join(' · '),
        row: matches?.length === 1 ? matches[0] : undefined,
        person,
      });
    }
  }
  return { targets };
}

async function review(scope: ChurchScope, context: StaffingContext, selection: Selection) {
  const { actor, data } = context;
  const { source, targets } = selection;
  const now = Date.now();
  const slots = targets.map(({ draft, row, person }) => {
    if (!row || !vacant(row)) {
      return null;
    }
    const slot = opening({ draft, row, data, now, custom: true });
    if (slot && person) {
      slot.people = slot.people.filter((entry) => entry === person);
    }
    return slot;
  });
  const { rank, reserve, warnings } = await ranking(scope, {
    now,
    data,
    rights: actor.rights,
    omitPositionId: source?.id,
    openings: slots.filter((slot) => slot !== null),
  });
  const seats: MatrixReview['seats'] = [];
  const choices: { slot: Opening; person: Account }[] = [];
  for (const [index, target] of targets.entries()) {
    const { date, title, timezone } = target.draft;
    const slot = slots[index];
    const label = { date, title, timezone, role: target.role };
    if (!slot) {
      seats.push({
        ...label,
        candidates: [],
        times: [],
        gap: target.row && !vacant(target.row) ? 'occupied' : 'matrix_missing',
      });
      continue;
    }
    const { candidates, gap } = rank(slot);
    for (const candidate of candidates) {
      const person = data.accounts.get(candidate.userId);
      if (person) {
        choices.push({ slot, person });
        if (target.person) {
          reserve(slot, person.userId);
        }
      }
    }
    seats.push({
      ...label,
      candidates,
      gap,
      times: chronological(slot.times).map(({ time, kind, dayOffset }) => ({
        time,
        kind,
        dayOffset,
      })),
    });
  }
  // Re-evaluate household preferences after all fixed lineup seats are reserved.
  for (const [index, seat] of seats.entries()) {
    const slot = slots[index];
    if (slot && targets[index]?.person) {
      for (const candidate of seat.candidates) {
        candidate.preferences = warnings({ ...slot.duty, userId: candidate.userId }).preferences;
      }
    }
  }
  return { seats, choices };
}

async function commit(
  scope: ChurchScope,
  selection: Selection,
  choices: { slot: Opening; person: Account }[],
) {
  const { db, churchId } = scope;
  const ids = new Set(choices.map(({ slot }) => slot.row.planId));
  const { source } = selection;
  if (source) {
    ids.add(source.planId);
    await db
      .update(position)
      .set({
        userId: null,
        membership: null,
        status: null,
        attendance: null,
        automatic: null,
      })
      .where(and(eq(position.churchId, churchId), eq(position.id, source.id)));
  }
  const values = choices.map(({ slot, person }) => ({ id: slot.row.id, ...identity(person) }));
  await db.execute(sql`
    UPDATE ${position} SET user_id = chosen."userId", membership = chosen.membership,
      status = 'assigned', signup_id = NULL, attendance = NULL, automatic = NULL
    FROM jsonb_to_recordset(${JSON.stringify(values)}::jsonb)
      AS chosen(id text, "userId" text, membership text)
    WHERE ${position.churchId} = ${churchId} AND ${position.id} = chosen.id`);
  await advance(scope, [...ids]);
}

export async function staffMatrix(options: {
  db: Database;
  churchId: string;
  userId: string;
  input: unknown;
  approval?: unknown;
}): Promise<MatrixReview | PlannerResult> {
  const parsed = matrixSchema.safeParse(options.input);
  const confirmation = approvalSchema.optional().safeParse(options.approval);
  if (!parsed.success || !confirmation.success) {
    return 'invalid';
  }
  const input = parsed.data;
  const approval = confirmation.data;
  const write = Boolean(approval);
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId: options.churchId };
      const context = await staffingContext(
        { ...scope, userId: options.userId },
        {
          plans: input.plans,
          type: write ? 'apply' : 'review',
        },
      );
      if (typeof context === 'string') {
        return context;
      }
      const { actor, data } = context;
      const selection =
        input.type === 'cell'
          ? cellTargets(context, input)
          : await lineupTargets(scope, { context, id: input.lineupId, write });
      if (typeof selection === 'string') {
        return selection;
      }
      if (approval) {
        const people = selection.targets.flatMap((target) =>
          target.person ? [target.person.userId] : [],
        );
        await lockVolunteers(db, approval.userId ? [approval.userId] : people);
      }
      const { seats, choices } = await review(scope, context, selection);
      const fingerprint = await digest(
        JSON.stringify([
          scope.churchId,
          identity(actor),
          input,
          seats,
          choices.map(({ slot, person }) => [
            slot.row.id,
            slot.duty,
            identity(person),
            slot.row.teamId && data.teams.get(slot.row.teamId)?.version,
          ]),
        ]),
      );
      if (!approval) {
        return { seats, fingerprint };
      }
      const direct = input.type === 'cell' && !input.sourceId;
      const changes = direct
        ? choices.filter(({ person }) => person.userId === approval.userId)
        : choices;
      if (
        direct !== Boolean(approval.userId) ||
        !changes.length ||
        fingerprint !== approval.fingerprint
      ) {
        return 'conflict';
      }
      await commit(scope, selection, changes);
      return 'ok';
    },
    write ? undefined : { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
