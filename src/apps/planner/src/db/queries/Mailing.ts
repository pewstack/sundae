import type { Database } from '@sundae/libs/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Mailing, MailingReview, Plan, PlannerResult, PlanTime } from '../../contracts';
import { permitsType, canSendForPosition } from '../../permissions';
import { dateAtOffset } from '../../Schedule';
import { mailingSchema, sendSchema } from '../../validations/Communication';
import { remainingDuty } from '../../Volunteers';
import {
  plannerDeliveryTable as delivery,
  plannerPlanTable as plan,
  plannerPositionTable as position,
} from '../index';
import { permitsPlans } from './Access';
import { digest } from './Digest';
import { staffingAccess } from './Ministries';
import { audience, enqueue, identity, member } from './Notices';
import type { Account, Enqueue } from './Notices';
import { readDuties } from './ReadSchedule';
import type { ChurchScope, PositionRow } from './Volunteers';

type Options = {
  db: Database;
  churchId: string;
  userId: string;
  input: unknown;
  upcomingServicesOnly?: boolean;
};
type Duty = NonNullable<Awaited<ReturnType<typeof readDuties>>>['result'][number];

export function mailingDates(
  duties: { row: { date: string }; times: Pick<PlanTime, 'kind' | 'dayOffset'>[] }[],
) {
  return [
    ...new Set(
      duties.flatMap(({ row, times }) =>
        times
          .filter((slot) => slot.kind === 'service')
          .map((slot) => dateAtOffset(row.date, slot.dayOffset)),
      ),
    ),
  ].toSorted();
}

export function positionDates(draft: Pick<Plan, 'date' | 'times' | 'starts'>, row: PositionRow) {
  const { times } = remainingDuty({ ...draft, ...row, now: Date.now() });
  return mailingDates([{ row: draft, times }]);
}

function groupRecipients(options: {
  data: Awaited<ReturnType<typeof audience>>;
  input: Mailing;
  actor: Account;
  userId: string;
  people: Map<Account, Duty[]>;
  duties: Duty[];
}) {
  const { input, actor, userId, people, data, duties } = options;
  const { teamId } = input;
  const request = input.audience === 'request';
  for (const duty of duties) {
    const { row, user, times } = duty;
    const slot = row.position;
    if (
      !user ||
      !times.length ||
      (teamId !== undefined && (slot.teamId ?? '') !== teamId) ||
      (request
        ? slot.status !== 'assigned'
        : !slot.requestId || (input.audience !== 'all' && slot.status !== input.audience))
    ) {
      continue;
    }
    const access = staffingAccess({
      teams: data.teams,
      target: slot,
      serviceTypeId: row.serviceTypeId,
      userId,
    });
    if (
      permitsType(user.rights, row.serviceTypeId) &&
      canSendForPosition(actor.rights, access.led) &&
      access.eligible(user.userId)
    ) {
      const group = people.get(user) ?? [];
      group.push(duty);
      people.set(user, group);
    }
  }
}

function permittedSender(options: {
  data: Awaited<ReturnType<typeof audience>>;
  userId: string;
  teamId?: string;
  records: { serviceTypeId: string }[];
}) {
  const { data, userId, teamId, records } = options;
  const actor = data.accounts.get(userId);
  if (
    !actor ||
    records.some((record) => !permitsType(actor.rights, record.serviceTypeId)) ||
    (!actor.rights.canSendRequests && !actor.rights.canRequestLed) ||
    (teamId !== undefined &&
      ((teamId !== '' && !data.teams.has(teamId)) ||
        !canSendForPosition(actor.rights, member(data, teamId, userId)?.leader)))
  ) {
    return null;
  }
  return actor;
}

async function prepare(
  scope: ChurchScope & Pick<Options, 'userId' | 'upcomingServicesOnly'>,
  input: Mailing,
  write: boolean,
) {
  const { db, churchId, userId } = scope;
  const { plans, teamId } = input;
  const query = db
    .select({ id: plan.id, version: plan.version, serviceTypeId: plan.serviceTypeId })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, churchId),
        inArray(
          plan.id,
          plans.map((row) => row.id),
        ),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
      ),
    )
    .orderBy(plan.id);
  const records = write ? await query.for('update') : await query;
  if (
    records.length !== plans.length ||
    records.some(
      (row) => !plans.some((target) => target.id === row.id && target.version === row.version),
    )
  ) {
    return null;
  }
  const data = await audience(scope, write ? 'dispatch' : undefined);
  const actor = permittedSender({ data, userId, teamId, records });
  if (
    !actor ||
    !(await permitsPlans(scope, { rights: actor.rights, ids: records.map((row) => row.id) }))
  ) {
    return null;
  }
  const people = new Map<Account, Duty[]>();
  const now = Date.now();
  const request = input.audience === 'request';
  for (const record of records) {
    // oxlint-disable-next-line no-await-in-loop -- Keep one plan’s conflict calculation in memory at a time.
    const duties = await readDuties({ ...scope, accounts: data.accounts, planId: record.id }, now);
    const rows = duties?.result ?? [];
    groupRecipients({
      input,
      data,
      userId,
      actor,
      people,
      duties: scope.upcomingServicesOnly
        ? rows.filter(({ row, times }) =>
            times.some((slot) => slot.kind === 'service' && (row.starts[slot.id] ?? 0) > now),
          )
        : rows,
    });
  }
  const recipients = [...people].map(([person, duties]) => ({
    name: person.name,
    dates: mailingDates(duties),
    overlap: duties.some((entry) => entry.warnings.overlap),
    unavailable: duties.some((entry) => entry.warnings.unavailable),
    ...(duties.some((entry) => entry.warnings.preferences) && {
      preferences: [...new Set(duties.flatMap((entry) => entry.warnings.preferences ?? []))],
    }),
  }));
  const review = [...people].map(([person, duties]) => [
    identity(person),
    duties.map(({ row, warnings }) => [
      row.position.id,
      row.position.requestId,
      row.position.status,
      warnings,
    ]),
  ]);
  const fingerprint = await digest(
    JSON.stringify([
      churchId,
      identity(actor),
      input.audience,
      teamId,
      records,
      review,
      recipients,
    ]),
  );
  const settings = teamId === undefined ? undefined : data.rules.get(teamId)?.settings;
  const template = (request ? settings?.requestText : settings?.messageText) ?? '';
  return { actor, people, review: { recipients, fingerprint, template } };
}

export async function previewMailing(options: Options): Promise<MailingReview | null> {
  const parsed = mailingSchema.safeParse(options.input);
  if (!parsed.success) {
    return null;
  }
  return await options.db.transaction(
    async (db) => {
      const result = await prepare({ ...options, db }, parsed.data, false);
      return result?.review ?? null;
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export async function sendMailing(options: Options & { locale: string }): Promise<PlannerResult> {
  const parsed = sendSchema.safeParse(options.input);
  if (!parsed.success) {
    return 'invalid';
  }
  const input = parsed.data;
  const { churchId, locale } = options;
  return await options.db.transaction(async (db) => {
    const scope = { ...options, db };
    const prepared = await prepare(scope, input, true);
    if (!prepared || prepared.review.fingerprint !== input.fingerprint || !prepared.people.size) {
      return 'conflict';
    }
    const { actor, people } = prepared;
    const target = input.audience;
    const request = target === 'request';
    const status = request || target === 'all' ? undefined : target;
    const changed = new Set<string>();
    const entries: Enqueue[] = [];
    const bookings: (typeof delivery.$inferInsert)[] = [];
    for (const [person, duties] of people) {
      const positions = [];
      for (const { row, warnings } of duties) {
        const { id, planId } = row.position;
        const requestId = row.position.requestId ?? crypto.randomUUID();
        if (request) {
          changed.add(planId);
          bookings.push({
            id: crypto.randomUUID(),
            churchId,
            positionId: id,
            requestId,
            reminder: false,
            locale,
            outcome: 'queued',
          });
        }
        positions.push({
          id,
          requestId,
          reviewed: request ? warnings : undefined,
          status,
        });
      }
      entries.push({
        person,
        event: JSON.stringify(['mail', actor.userId, input.nonce, input.fingerprint]),
        scope: { positions, actor: identity(actor) },
        content: {
          kind: request ? 'request' : 'message',
          dates: mailingDates(duties),
          body: input.body,
          name: actor.name,
        },
      });
    }
    if (changed.size) {
      await db.insert(delivery).values(bookings);
      await db
        .update(position)
        .set({ requestId: delivery.requestId, status: 'pending', automatic: null })
        .from(delivery)
        .where(
          and(
            eq(position.churchId, churchId),
            eq(delivery.churchId, position.churchId),
            eq(delivery.positionId, position.id),
            inArray(
              delivery.id,
              bookings.map((row) => row.id),
            ),
          ),
        );
      await db
        .update(plan)
        .set({ version: sql`${plan.version} + 1` })
        .where(and(eq(plan.churchId, churchId), inArray(plan.id, [...changed])));
    }
    await enqueue(scope, entries);
    return 'ok';
  });
}
