import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, between, eq, inArray } from 'drizzle-orm';
import type { Overview, OverviewPlan, Period, RotationRole, Workload } from '../../contracts';
import { movePeriod, periodLength, serviceSummary } from '../../MultiWeek';
import { orderedItems } from '../../Order';
import { dateAtOffset } from '../../Schedule';
import { overviewSchema } from '../../validations';
import { positionGroup } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerPositionTable as position,
} from '../index';
import { churchCalendar } from './ChurchCalendar';
import type { Scope } from './Music';
import { publishedTypes, readSnapshot } from './ReadPlanner';
import type { ChurchScope } from './Volunteers';
import { assignee, roster } from './Volunteers';

async function overviewRows(options: {
  db: DbExecutor;
  churchId: string;
  period: Period;
  canEdit: boolean;
}) {
  const { db, churchId, period, canEdit } = options;
  const source = canEdit ? plan : publication;
  return await db
    .select({
      id: source.id,
      date: source.date,
      title: source.title,
      theme: source.theme,
      series: source.series,
      season: source.season,
      speaker: source.speaker,
      worshipLeader: source.worshipLeader,
      serviceTypeId: source.serviceTypeId,
      timezone: source.timezone,
      scripture: source.scripture,
      order: source.order,
      times: source.times,
      cancelled: source.cancelled,
      version: source.version,
      ...(canEdit ? {} : { service: publication.serviceName }),
    })
    .from(source)
    .where(
      and(
        eq(source.churchId, churchId),
        eq(source.archived, false),
        between(source.date, period.from, period.to),
        period.serviceTypeId ? eq(source.serviceTypeId, period.serviceTypeId) : undefined,
      ),
    )
    .orderBy(source.date, source.id);
}

type Records = Awaited<ReturnType<typeof overviewRows>>;

async function teamStats(
  options: ChurchScope & { coordinatorId: string; period: Period; records: Records },
) {
  const { db, churchId, coordinatorId, records, period } = options;
  const accounts = await roster(options);
  if (!accounts.get(coordinatorId)?.coordinator) {
    return null;
  }
  const people = new Map<string, Workload>();
  for (const { userId, name } of accounts.values()) {
    people.set(userId, { userId, name, dates: [], assigned: 0, pending: 0, accepted: 0 });
  }
  const plans = new Map(records.filter((row) => !row.cancelled).map((row) => [row.id, row]));
  const positions = await db
    .select()
    .from(position)
    .where(and(eq(position.churchId, churchId), inArray(position.planId, [...plans.keys()])))
    .orderBy(position.name, position.id);
  const roles = new Map<string, RotationRole>();
  const coverage = new Map<string, { serviceId: string | null; accepted: boolean }[]>();
  for (const row of positions) {
    const record = plans.get(row.planId);
    if (!record) {
      continue;
    }
    const member = assignee(row, accounts);
    const slots = coverage.get(record.id) ?? [];
    slots.push({
      serviceId: row.serviceId,
      accepted: Boolean(member && row.status === 'accepted'),
    });
    coverage.set(record.id, slots);
    if (record.date < period.from) {
      continue;
    }
    const person = member && people.get(member.userId);
    if (person && row.status && row.status !== 'declined') {
      person[row.status] += 1;
      if (!person.dates.includes(record.date)) {
        person.dates.push(record.date);
      }
    }
    const time = record.times.find((slot) => slot.id === row.serviceId)?.time ?? null;
    const role = {
      serviceTypeId: record.serviceTypeId,
      name: row.name,
      group: positionGroup(row.group),
      time,
    };
    roles.set(JSON.stringify(role), role);
  }
  return {
    coverage,
    team: {
      roles: [...roles.values()],
      people: [...people.values()].map((person) => ({ ...person, dates: person.dates.toSorted() })),
    },
  };
}

export async function readOverview(options: {
  db: Database;
  churchId: string;
  canEdit: boolean;
  coordinatorId?: string;
  songs?: Scope['songs'];
  view: unknown;
  now?: Date;
}): Promise<Overview | null> {
  const parsed = overviewSchema.safeParse(options.view);
  if (!parsed.success) {
    return null;
  }
  const { churchId, canEdit, coordinatorId } = options;
  const { serviceTypeId, compare = false } = parsed.data;
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId };
      const calendar = await churchCalendar({ ...scope, now: options.now });
      if (!calendar) {
        return null;
      }
      const from = parsed.data.from ?? calendar.today;
      const period = { from, to: parsed.data.to ?? dateAtOffset(from, 27), serviceTypeId };
      const range = compare ? { ...period, from: movePeriod(period, -1).from } : period;
      if (
        periodLength(period) < 1 ||
        periodLength(period) > 366 ||
        !overviewSchema.safeParse(range).success
      ) {
        return null;
      }
      const setup = canEdit ? await readSnapshot({ ...scope, canEdit, view: 'templates' }) : null;
      const types = setup?.types ?? (await publishedTypes(db, churchId));
      const records = await overviewRows({ ...scope, period: range, canEdit });
      const stats =
        canEdit && coordinatorId
          ? await teamStats({ ...scope, records, period, coordinatorId })
          : undefined;
      const plans = records.map(
        ({ order, times, scripture, version, service, ...row }): OverviewPlan => {
          const items = orderedItems(order.items);
          const positions =
            stats && !row.cancelled ? (stats.coverage.get(row.id) ?? []) : undefined;
          return {
            ...row,
            service: service ?? types.find((type) => type.id === row.serviceTypeId)?.name ?? '',
            services: times
              .filter((slot) => slot.kind === 'service')
              .map((slot) =>
                serviceSummary({
                  items,
                  slot,
                  scripture,
                  positions,
                  music: Boolean(options.songs),
                }),
              ),
            draft: canEdit
              ? {
                  version,
                  items: items.map(({ id, title, section, kind, key, serviceIds }) => ({
                    times: serviceIds?.map(
                      (serviceId) => times.find((slot) => slot.id === serviceId)?.time ?? '',
                    ),
                    id,
                    title,
                    kind,
                    section,
                    key,
                  })),
                }
              : undefined,
          };
        },
      );
      return { period, compare, types, plans, templates: setup?.templates, team: stats?.team };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
