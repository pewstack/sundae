import type { Database } from '@sundae/libs/db';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { Attachment, MediaPin, Plan, PlanTime, Position, ServiceOrder } from '../../contracts';
import { includesService } from '../../Order';
import type { PlannerRights } from '../../permissions';
import { appliesToService } from '../../Volunteers';
import {
  plannerFileTable as file,
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerPublicationTable as publication,
  plannerServiceTypeTable as service,
} from '../index';
import { planFilter } from './Access';
import { describeFile, mediaOwner } from './MediaLibrary';
import { positionChoices, roleChoices } from './MediaPins';
import { ministries, staffingAccess } from './Ministries';
import type { ChurchScope } from './Volunteers';
import { assignee, locksSchedule, positionsFor, roster } from './Volunteers';

type Published = {
  id: string;
  serviceTypeId: string;
  media: MediaPin[];
  times: PlanTime[];
  order: ServiceOrder;
};

type Viewer = ChurchScope & { userId: string; accounts: Awaited<ReturnType<typeof roster>> };

async function memberPins(scope: Viewer, record: Published) {
  const { media, times, order, serviceTypeId } = record;
  if (!media.some((pin) => pin.positionId ?? pin.roleId)) {
    return media;
  }
  const { accounts, userId } = scope;
  const rows = await positionsFor(scope, record.id);
  const positions = rows.filter(
    (row) => locksSchedule(row) && assignee(row, accounts)?.userId === userId,
  );
  const teams = await ministries({
    ...scope,
    accounts,
    ids: positions.flatMap((row) => (row.teamId ? [row.teamId] : [])),
  });
  const eligible = positions.filter((row) =>
    staffingAccess({ teams, userId, serviceTypeId, target: row }).eligible(userId),
  );
  return media.filter((pin) => {
    if (!pin.positionId && !pin.roleId) {
      return true;
    }
    const item = order.items.find((row) => row.id === pin.itemId);
    return eligible.some(
      (row) =>
        (pin.positionId
          ? pin.positionId === row.id
          : row.teamId === pin.teamId && row.teamPositionId === pin.roleId) &&
        times.some(
          (slot) =>
            slot.kind === 'service' &&
            appliesToService(row, slot.id) &&
            (!pin.itemId || (item && includesService(item, slot.id))),
        ),
    );
  });
}

async function filesFor(scope: ChurchScope, pins: MediaPin[]) {
  const result = new Map<string, ReturnType<typeof describeFile>>();
  if (!pins.length) {
    return result;
  }
  const owner = await mediaOwner(scope);
  if (!owner) {
    return result;
  }
  const rows = await scope.db
    .select()
    .from(file)
    .where(
      and(
        eq(file.churchId, scope.churchId),
        eq(file.deleting, false),
        inArray(
          file.id,
          pins.map((pin) => pin.fileId),
        ),
      ),
    );
  for (const row of rows) {
    result.set(row.id, describeFile(owner, row));
  }
  return result;
}

function attachments(
  pins: MediaPin[],
  files: Awaited<ReturnType<typeof filesFor>>,
  draft: boolean,
): Attachment[] {
  return pins.flatMap(({ fileId, itemId, recurring, audience, teamId, positionId, roleId }) => {
    const stored = files.get(fileId);
    return stored
      ? [
          {
            ...stored,
            itemId,
            recurring,
            ...(draft && { audience, teamId, positionId: positionId ?? roleId }),
          },
        ]
      : [];
  });
}

export async function recurringMedia(
  scope: ChurchScope,
  types: { id: string; media: MediaPin[] }[],
) {
  const teams = await ministries(scope);
  const files = await filesFor(
    scope,
    types.flatMap((type) => type.media),
  );
  return Object.fromEntries(
    types.map((type) => [
      type.id,
      {
        files: attachments(type.media, files, true),
        choices: roleChoices(teams, type.id),
      },
    ]),
  );
}

export async function draftMedia(
  scope: ChurchScope & { rights: PlannerRights },
  record: { active: Plan; media: MediaPin[]; choices: Position[] },
) {
  const { active, media, choices } = record;
  const { canManageMedia, canPublish } = scope.rights;
  if ((!canManageMedia && !canPublish) || active.archived || active.cancelled) {
    return {};
  }
  const files = await filesFor(scope, media);
  // Reuse the leader definitions, including remapped positions on copies.
  const positions = positionChoices(choices, active.times);
  const local = media.map((pin) =>
    pin.positionId
      ? {
          ...pin,
          audience: positions.find((row) => row.id === pin.positionId)?.label ?? pin.audience,
        }
      : pin,
  );
  return {
    attachments: attachments(local, files, true),
    mediaChoices: canManageMedia ? positions : undefined,
  };
}

export async function publishedMedia(scope: ChurchScope & { userId?: string }, record: Published) {
  if (!scope.userId || !record.media.length) {
    return [];
  }
  const { userId } = scope;
  const accounts = await roster(scope, [userId]);
  if (!accounts.has(userId)) {
    return [];
  }
  const pins = await memberPins({ ...scope, userId, accounts }, record);
  return attachments(pins, await filesFor(scope, pins), false);
}

async function mayRead(scope: Viewer, id: string) {
  const { db, churchId, userId, accounts } = scope;
  const actor = accounts.get(userId);
  if (!actor) {
    return false;
  }
  if (actor.rights.canManageMedia) {
    return true;
  }
  const pin = JSON.stringify([{ fileId: id }]);
  if (actor.rights.canPublish) {
    const [review] = await db
      .select({ id: plan.id })
      .from(plan)
      .innerJoin(
        service,
        and(eq(service.churchId, plan.churchId), eq(service.id, plan.serviceTypeId)),
      )
      .where(
        and(
          eq(plan.churchId, churchId),
          planFilter(plan, actor.rights),
          eq(plan.archived, false),
          eq(plan.cancelled, false),
          or(sql`${plan.media} @> ${pin}::jsonb`, sql`${service.media} @> ${pin}::jsonb`),
        ),
      )
      .limit(1);
    if (review) {
      return true;
    }
  }
  // A recurring asset can appear in years of large orders. Only load an
  // order for a restricted file when the reader has a matching commitment.
  const shared = and(
    eq(publication.churchId, churchId),
    planFilter(publication, actor.rights),
    eq(publication.archived, false),
    eq(publication.cancelled, false),
    sql`${publication.media} @> ${pin}::jsonb`,
  );
  const [unrestricted] = await db
    .select({ id: publication.id })
    .from(publication)
    .where(
      and(
        shared,
        sql`EXISTS (SELECT 1 FROM jsonb_array_elements(${publication.media}) entry
      WHERE entry->>'fileId' = ${id} AND NOT (entry ?| '{positionId,roleId}'))`,
      ),
    )
    .limit(1);
  if (unrestricted) {
    return true;
  }
  const rows = await db
    .select({
      id: publication.id,
      serviceTypeId: publication.serviceTypeId,
      media: publication.media,
      times: publication.times,
      order: publication.order,
    })
    .from(publication)
    .where(
      and(
        shared,
        sql`EXISTS (SELECT 1 FROM ${position}
    WHERE ${position.churchId} = ${churchId} AND ${position.planId} = ${publication.id}
      AND ${position.userId} = ${userId} AND ${position.membership} = ${actor.membership}
      AND ${position.status} IN ('pending', 'accepted'))`,
      ),
    );
  for (const row of rows) {
    const media = row.media.filter((entry) => entry.fileId === id);
    // oxlint-disable-next-line no-await-in-loop -- Stop at the first qualifying publication.
    const visible = await memberPins(scope, { ...row, media });
    if (visible.length) {
      return true;
    }
  }
  return false;
}

export async function readMediaObject(options: {
  db: Database;
  churchId: string;
  organizationId: string;
  userId: string;
  id: string;
}) {
  const { churchId, userId, id } = options;
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId, userId };
      const owner = await mediaOwner(scope);
      if (owner?.organizationId !== options.organizationId) {
        return null;
      }
      const accounts = await roster(scope, [userId]);
      if (!(await mayRead({ ...scope, accounts }, id))) {
        return null;
      }
      const [row] = await db
        .select()
        .from(file)
        .where(and(eq(file.churchId, churchId), eq(file.id, id), eq(file.deleting, false)));
      return row && owner ? describeFile(owner, row) : null;
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
