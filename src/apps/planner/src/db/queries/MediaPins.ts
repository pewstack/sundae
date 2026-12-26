import { and, eq, sql } from 'drizzle-orm';
import type {
  MediaChange,
  MediaChoice,
  MediaPin,
  MediaResult,
  PlanTime,
  Position,
} from '../../contracts';
import { attachmentLimit } from '../../contracts/Media';
import { includesService } from '../../Order';
import { serviceScope } from '../../Volunteers';
import {
  plannerFileTable as file,
  plannerPublicationTable as publication,
  plannerServiceTypeTable as service,
  plannerPlanTable as plan,
} from '../index';
import { availableTeams, ministries } from './Ministries';
import type { ChurchScope } from './Volunteers';
import { positionsFor, roster } from './Volunteers';

export async function mediaManager(scope: ChurchScope & { userId: string; lock?: 'assignment' }) {
  const accounts = await roster(scope, [scope.userId]);
  const account = accounts.get(scope.userId);
  return account?.rights.canManageMedia ? account.rights : null;
}

type Edit = Extract<MediaChange, { target: unknown }>;

export function roleChoices(
  teams: Awaited<ReturnType<typeof ministries>>,
  id: string,
): MediaChoice[] {
  return availableTeams(teams, id).flatMap((team) =>
    team.positions.map((role) => ({
      id: role.id,
      teamId: team.id,
      label: `${team.name} · ${role.name}`,
    })),
  );
}

export function positionChoices(positions: Position[], times?: PlanTime[]): MediaChoice[] {
  return positions.map((row, index) => ({
    id: row.id,
    label: [
      index + 1,
      row.group,
      row.name,
      row.seat,
      times
        ?.filter((time) => serviceScope(row)?.includes(time.id))
        .map((time) => time.time)
        .join(', '),
    ]
      .filter(Boolean)
      .join(' · '),
  }));
}

// Both copies use live position IDs, but their items and attachments can differ.
export async function splitPositionFiles(
  scope: ChurchScope,
  options: { planId: string; splits: Map<string, { remaining: Position; pastId: string }> },
) {
  const { db, churchId } = scope;
  const { planId, splits } = options;
  async function remap(table: typeof plan | typeof publication) {
    const target = and(eq(table.churchId, churchId), eq(table.id, planId));
    const [source] = await db
      .select({ media: table.media, order: table.order })
      .from(table)
      .where(and(target, sql`jsonb_path_exists(${table.media}, '$[*].positionId')`))
      .for('update');
    if (!source) {
      return;
    }
    const media = source.media.map((pin) => {
      const split = pin.positionId && splits.get(pin.positionId);
      if (!split) {
        return pin;
      }
      // Shared files follow the remaining seat. Past-only items stay with the earlier volunteer.
      const item = source.order.items.find((row) => row.id === pin.itemId);
      const remaining = serviceScope(split.remaining)?.some(
        (id) => !item || includesService(item, id),
      );
      const positionId = remaining ? split.remaining.id : split.pastId;
      return positionId === pin.positionId ? pin : { ...pin, positionId };
    });
    if (media.some((pin, index) => pin !== source.media[index])) {
      await db.update(table).set({ media }).where(target);
    }
  }
  await remap(plan);
  await remap(publication);
}

async function newPin(scope: ChurchScope, change: Edit): Promise<MediaPin | null> {
  const { target, positionId, teamId, fileId } = change;
  const [stored] = await scope.db
    .select({ id: file.id })
    .from(file)
    .where(and(eq(file.churchId, scope.churchId), eq(file.id, fileId), eq(file.deleting, false)))
    .for('share');
  if (!stored) {
    return null;
  }
  const recurring = target.type === 'service';
  const base = {
    fileId,
    ...(recurring && { recurring }),
    ...(target.itemId && { itemId: target.itemId }),
  };
  if (!positionId) {
    return teamId ? null : base;
  }
  const choices = recurring
    ? roleChoices(await ministries({ ...scope, lock: 'share' }), target.id)
    : positionChoices(await positionsFor(scope, target.id));
  const choice = choices.find((row) => row.id === positionId && row.teamId === teamId);
  return choice
    ? {
        ...base,
        audience: choice.label,
        ...(recurring ? { teamId, roleId: positionId } : { positionId }),
      }
    : null;
}

async function revisedPins(scope: ChurchScope, pins: MediaPin[], change: Edit) {
  const { fileId, target, replace } = change;
  const remove = change.type === 'detach' ? fileId : replace;
  const next = pins.filter((pin) => pin.fileId !== remove || pin.itemId !== target.itemId);
  if (remove && pins.length === next.length) {
    return 'conflict' as const;
  }
  if (change.type === 'attach') {
    if (next.some((pin) => pin.fileId === fileId && pin.itemId === target.itemId)) {
      return 'media_duplicate' as const;
    }
    const pin = await newPin(scope, change);
    if (!pin || next.length >= attachmentLimit) {
      return 'invalid' as const;
    }
    next.push(pin);
  }
  return next;
}

export async function editAttachments(
  scope: ChurchScope & { userId: string },
  change: Edit,
): Promise<MediaResult> {
  const { db, churchId } = scope;
  const { id, version, itemId, type } = change.target;
  const recurring = type === 'service';
  const table = recurring ? service : plan;
  const target = and(eq(table.churchId, churchId), eq(table.id, id), eq(table.version, version));
  const [row] = recurring
    ? await db.select().from(service).where(target).for('update')
    : await db
        .select()
        .from(plan)
        .where(and(target, eq(plan.cancelled, false), eq(plan.archived, false)))
        .for('update');
  // Check grants after waiting for the same draft lock used by publication.
  const rights = await mediaManager({ ...scope, lock: 'assignment' });
  if (!rights) {
    return 'unavailable';
  }
  const canEdit = itemId ? rights.canEditOrder : rights.canEditDetails;
  if (recurring ? !rights.canManageTypes || itemId : !canEdit) {
    return 'unavailable';
  }
  if (
    !row ||
    (itemId && (!('order' in row) || !row.order.items.some((item) => item.id === itemId)))
  ) {
    return 'conflict';
  }
  const media = await revisedPins(scope, row.media, change);
  if (typeof media === 'string') {
    return media;
  }
  await db
    .update(table)
    .set({ media, version: version + 1 })
    .where(target);
  return 'ok';
}
