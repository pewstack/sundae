import type { DbExecutor } from '@sundae/libs/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { churchTeamTable as team, churchTeamMemberTable as member } from '../index';

type Scope = { db: DbExecutor; churchId: string };

export async function churchTeams(scope: Scope & { ids?: string[]; lock?: 'share' | 'update' }) {
  const { db, churchId, ids, lock } = scope;
  const query = db
    .select({ id: team.id, name: team.name, version: team.version })
    .from(team)
    .where(and(eq(team.churchId, churchId), ids && inArray(team.id, ids)))
    .orderBy(team.id);
  return lock ? await query.for(lock) : await query;
}

export async function churchTeamMembers(scope: Scope, teamIds: string[]) {
  return await scope.db
    .select()
    .from(member)
    .where(and(eq(member.churchId, scope.churchId), inArray(member.teamId, teamIds)));
}

// The caller holds the team's update lock while changing its roster and app-specific settings.
export async function saveChurchTeam(
  scope: Scope,
  edit: { id: string; version: number; name: string },
) {
  const { db, churchId } = scope;
  if (!edit.version) {
    await db.insert(team).values({ churchId, id: edit.id, name: edit.name });
    return;
  }
  await db
    .update(team)
    .set({ name: edit.name, version: sql`${team.version} + 1` })
    .where(and(eq(team.churchId, churchId), eq(team.id, edit.id)));
}

export async function saveChurchTeamMember(
  scope: Scope,
  edit: Omit<typeof member.$inferInsert, 'churchId'>,
) {
  const { db, churchId } = scope;
  await db
    .insert(member)
    .values({ churchId, ...edit })
    .onConflictDoUpdate({
      target: [member.churchId, member.teamId, member.userId],
      set: {
        active: edit.active,
        leader: edit.leader,
        organizationMemberId: edit.organizationMemberId,
        churchMemberId: edit.churchMemberId,
      },
    });
}
