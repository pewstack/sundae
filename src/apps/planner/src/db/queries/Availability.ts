import {
  churchTable,
  churchTeamTable as team,
  churchTeamMemberTable as member,
} from '@sundae/app-churches/db';
import { and, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import type {
  Availability,
  AvailabilitySettings,
  HouseholdLink,
  PersonalChange,
  PlannerResult,
} from '../../contracts';
import {
  plannerAvailabilityTable as profile,
  plannerHouseholdTable as link,
  plannerUnavailableTable as unavailable,
} from '../index';
import { digest } from './Digest';
import type { Account } from './Notices';
import type { ChurchScope } from './Volunteers';
import { lockVolunteers, roster } from './Volunteers';

type Scope = ChurchScope & { userId: string };
type Link = typeof link.$inferSelect;
type Household = Extract<PersonalChange, { type: 'household' }>['edit'];

async function settings(scope: ChurchScope, actor: Account) {
  const { churchId, db } = scope;
  const { userId, membership } = actor;
  const [record] = await db
    .select()
    .from(profile)
    .where(
      and(
        eq(profile.churchId, churchId),
        eq(profile.userId, userId),
        eq(profile.membership, membership),
      ),
    );
  const defaults: AvailabilitySettings = {
    sharing: false,
    blocks: [],
    preferences: { monthly: null, weeks: [], times: [], limits: [] },
  };
  return {
    settings: record?.settings ?? defaults,
    version: record?.version ?? (await digest(JSON.stringify([churchId, userId, membership]))),
  };
}

async function personalTeams(scope: ChurchScope, options: { actor: Account; lock?: boolean }) {
  const { actor, lock } = options;
  const query = scope.db
    .select({ id: team.id, name: team.name })
    .from(team)
    .innerJoin(member, and(eq(team.churchId, member.churchId), eq(team.id, member.teamId)))
    .where(
      and(
        eq(team.churchId, scope.churchId),
        eq(member.userId, actor.userId),
        eq(member.organizationMemberId, actor.organizationMemberId),
        actor.churchMemberId
          ? eq(member.churchMemberId, actor.churchMemberId)
          : isNull(member.churchMemberId),
        eq(member.active, true),
      ),
    )
    .orderBy(team.id);
  return lock ? await query.for('share') : await query;
}

export async function householdRows(
  scope: ChurchScope,
  options: { ids: string[]; personal?: boolean },
) {
  const { ids, personal } = options;
  return await scope.db
    .select()
    .from(link)
    .where(
      and(
        eq(link.churchId, scope.churchId),
        or(inArray(link.owner, ids), inArray(link.partner, ids)),
        or(eq(link.confirmed, true), personal ? gt(link.expires, new Date()) : undefined),
      ),
    )
    .orderBy(link.expires);
}

export function validLink(row: Link, accounts: Map<string, Account>) {
  return (
    accounts.get(row.owner)?.membership === row.membership &&
    (!row.partner || accounts.get(row.partner)?.membership === row.partnerMembership)
  );
}

async function confirmation(row: Link) {
  return await digest(JSON.stringify([row.id, row.partner, row.partnerMembership]));
}

function linkState(row: Link, userId: string) {
  if (row.confirmed) {
    return 'linked';
  }
  if (!row.partner) {
    return 'invite';
  }
  return row.owner === userId ? 'confirm' : 'waiting';
}

async function personalLinks(scope: Scope) {
  const { userId } = scope;
  const rows = await householdRows(scope, { ids: [userId], personal: true });
  if (!rows.length) {
    return [];
  }
  const accounts = await roster(
    scope,
    rows.flatMap((row) => [row.owner, row.partner ?? '']),
  );
  return await Promise.all(
    rows
      .filter((row) => validLink(row, accounts))
      .map(async (row): Promise<HouseholdLink> => {
        const owner = row.owner === userId;
        const person = owner ? row.partner : row.owner;
        const state = linkState(row, userId);
        return {
          id: row.id,
          mode: row.mode,
          state,
          ...(person && { name: accounts.get(person)?.name }),
          ...(state === 'confirm' && { confirmation: await confirmation(row) }),
        };
      }),
  );
}

export async function readAvailability(scope: Scope, actor: Account): Promise<Availability> {
  const [church] = await scope.db
    .select({ timezone: churchTable.timezone })
    .from(churchTable)
    .where(eq(churchTable.id, scope.churchId));
  const saved = await settings(scope, actor);
  const teams = await personalTeams(scope, { actor });
  const links = await personalLinks(scope);
  const { preferences } = saved.settings;
  return {
    ...saved.settings,
    preferences: {
      ...preferences,
      limits: preferences.limits.filter((limit) => teams.some((row) => row.id === limit.teamId)),
    },
    version: saved.version,
    timezone: church?.timezone ?? 'UTC',
    teams,
    links,
  };
}

async function invite(
  scope: Scope,
  options: { actor: Account; mode: Link['mode'] },
): Promise<PlannerResult> {
  const { db, churchId, userId } = scope;
  const { actor, mode } = options;
  const existing = await householdRows(scope, { ids: [userId], personal: true });
  if (
    existing.some(
      (entry) => entry.owner === userId && !entry.partner && entry.membership === actor.membership,
    )
  ) {
    return 'conflict';
  }
  await db.insert(link).values({
    churchId,
    id: crypto.randomUUID(),
    owner: userId,
    membership: actor.membership,
    mode,
    expires: new Date(Date.now() + 86_400_000),
  });
  return 'ok';
}

async function joinHousehold(
  scope: Scope,
  options: { row: Link; accounts: Map<string, Account>; actor: Account },
): Promise<PlannerResult> {
  const { db, churchId, userId } = scope;
  const { row, accounts, actor } = options;
  if (row.partner || row.owner === userId) {
    return 'conflict';
  }
  const target = and(eq(link.churchId, churchId), eq(link.id, row.id));
  const existing = await householdRows(scope, { ids: [userId], personal: true });
  if (
    existing.some(
      (entry) =>
        validLink(entry, accounts) && (entry.owner === row.owner || entry.partner === row.owner),
    )
  ) {
    return 'conflict';
  }
  await db.update(link).set({ partner: userId, partnerMembership: actor.membership }).where(target);
  return 'ok';
}

async function changeHousehold(scope: Scope, edit: Household): Promise<PlannerResult> {
  const { db, churchId, userId } = scope;
  const target = and(eq(link.churchId, churchId), eq(link.id, 'id' in edit ? edit.id : ''));
  const [row] =
    edit.kind === 'invite' ? [] : await db.select().from(link).where(target).for('update');
  const ids = [userId, row?.owner, row?.partner].filter((id): id is string => Boolean(id));
  const accounts = await roster({ ...scope, lock: 'assignment' }, ids);
  const actor = accounts.get(userId);
  if (!actor) {
    return 'unavailable';
  }
  await lockVolunteers(db, ids);
  if (edit.kind === 'invite') {
    return await invite(scope, { actor, mode: edit.mode });
  }
  if (
    !row ||
    !validLink(row, accounts) ||
    (!row.confirmed && row.expires.getTime() <= Date.now())
  ) {
    return 'conflict';
  }
  if (edit.kind === 'remove' && (row.owner === userId || row.partner === userId)) {
    await db.delete(link).where(target);
    return 'ok';
  }
  if (edit.kind === 'join' && edit.mode === row.mode) {
    return await joinHousehold(scope, { row, accounts, actor });
  }
  if (
    edit.kind === 'confirm' &&
    linkState(row, userId) === 'confirm' &&
    edit.confirmation === (await confirmation(row))
  ) {
    await db.update(link).set({ confirmed: true }).where(target);
    return 'ok';
  }
  return 'conflict';
}

function day(scope: Scope, date: string) {
  return and(
    eq(unavailable.churchId, scope.churchId),
    eq(unavailable.userId, scope.userId),
    eq(unavailable.date, date),
  );
}

export async function changeAvailability(
  scope: Scope,
  change: PersonalChange,
): Promise<PlannerResult> {
  const { db, churchId, userId } = scope;
  // Match church disablement, then lock current memberships before the volunteer.
  await db
    .select({ id: churchTable.id })
    .from(churchTable)
    .where(eq(churchTable.id, churchId))
    .for('key share');
  if (change.type === 'household') {
    return await changeHousehold(scope, change.edit);
  }
  const accounts = await roster({ ...scope, lock: 'assignment' }, [userId]);
  const actor = accounts.get(userId);
  if (!actor) {
    return 'unavailable';
  }
  if (change.type === 'settings' && change.edit.kind === 'preferences') {
    const teams = await personalTeams(scope, { actor, lock: true });
    if (
      change.edit.preferences.limits.some((limit) => !teams.some((row) => row.id === limit.teamId))
    ) {
      return 'invalid';
    }
  }
  await lockVolunteers(db, [userId]);
  if (change.type === 'availability') {
    if (change.unavailable) {
      await db
        .insert(unavailable)
        .values({ churchId, userId, date: change.date })
        .onConflictDoNothing();
      return 'ok';
    }
    await db.delete(unavailable).where(day(scope, change.date));
    return 'ok';
  }
  const saved = await settings(scope, actor);
  if (saved.version !== change.version) {
    return 'conflict';
  }
  const next = saved.settings;
  const { edit } = change;
  switch (edit.kind) {
    case 'block': {
      const blocks = next.blocks.filter((row) => row.id !== edit.block.id);
      if (blocks.length >= 200) {
        return 'invalid';
      }
      if (edit.replaceDate) {
        const removed = await db
          .delete(unavailable)
          .where(day(scope, edit.replaceDate))
          .returning();
        if (!removed.length) {
          return 'conflict';
        }
      }
      next.blocks = [...blocks, edit.block].toSorted((a, b) => a.from.localeCompare(b.from));
      break;
    }
    case 'delete': {
      next.blocks = next.blocks.filter((row) => row.id !== edit.id);
      break;
    }
    case 'preferences': {
      next.preferences = edit.preferences;
      break;
    }
    case 'sharing': {
      next.sharing = edit.enabled;
      break;
    }
    default: {
      return 'invalid';
    }
  }
  const values = { membership: actor.membership, version: crypto.randomUUID(), settings: next };
  await db
    .insert(profile)
    .values({ churchId, userId, ...values })
    .onConflictDoUpdate({ target: [profile.churchId, profile.userId], set: values });
  return 'ok';
}
