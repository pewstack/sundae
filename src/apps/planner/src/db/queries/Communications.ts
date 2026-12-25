import type { Database } from '@sundae/libs/db';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Communications, CommunicationRule, PlannerResult } from '../../contracts';
import { communicationSchema } from '../../validations/Communication';
import {
  plannerDeviceTable as device,
  plannerNoticeTable as notice,
  plannerPreferenceTable as preference,
  plannerCommunicationRuleTable as rule,
} from '../index';
import { visibleNotices } from './NoticeAccess';
import type { Account, Audience } from './Notices';
import { audience, defaults, enqueue, identity, manages, member, preferences } from './Notices';
import type { ChurchScope } from './Volunteers';

type Options = { db: Database; churchId: string; userId: string };

function directory(data: Audience, actor: Account) {
  const teams: Communications['teams'] = [];
  for (const { id, name } of [{ id: '', name: '' }, ...data.teams.values()]) {
    const joined = Boolean(member(data, id, actor.userId));
    const manage = manages(data, id, actor);
    if (joined || manage) {
      const saved = data.rules.get(id);
      const settings = saved?.settings ?? {
        service: 0,
        rehearsal: 0,
        gap: 0,
        requestText: '',
        reminderText: '',
        messageText: '',
      };
      teams.push({
        id,
        name,
        member: joined,
        rule: manage ? { ...settings, teamId: id, version: saved?.version ?? 0 } : undefined,
      });
    }
  }
  return teams;
}

export async function readCommunications(
  options: Options & { locale: string; teamId?: string },
): Promise<Communications | null> {
  const { churchId, userId, locale, teamId } = options;
  if (teamId !== undefined && typeof teamId !== 'string') {
    return null;
  }
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId };
      const data = await audience(scope);
      const person = data.accounts.get(userId);
      if (!person || (teamId && !member(data, teamId, userId))) {
        return null;
      }
      const items = await db
        .select()
        .from(notice)
        .where(
          and(
            eq(notice.churchId, churchId),
            eq(notice.userId, userId),
            eq(notice.membership, person.membership),
            teamId
              ? sql`${notice.scope}->>'teamId' = ${teamId} AND ${notice.content}->>'kind' = 'chat'`
              : undefined,
          ),
        )
        .orderBy(desc(notice.createdAt), desc(notice.id))
        .limit(60);
      const inbox = await visibleNotices(scope, { data, person, items, now: Date.now() });
      const devices = await db
        .select({ id: device.id })
        .from(device)
        .where(
          and(
            eq(device.churchId, churchId),
            eq(device.userId, userId),
            eq(device.membership, person.membership),
          ),
        );
      return {
        inbox,
        deviceCount: devices.length,
        preferences: (await preferences(scope, person)) ?? defaults(locale),
        teams: directory(data, person),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

async function saveRule(
  scope: ChurchScope,
  actor: Account,
  input: CommunicationRule,
): Promise<PlannerResult> {
  const { teamId, version, ...settings } = input;
  const { db, churchId } = scope;
  const values = { ...identity(actor), version: version + 1, settings };
  const rows =
    version === 0
      ? await db
          .insert(rule)
          .values({ churchId, teamId, ...values })
          .onConflictDoNothing()
          .returning()
      : await db
          .update(rule)
          .set(values)
          .where(
            and(eq(rule.churchId, churchId), eq(rule.teamId, teamId), eq(rule.version, version)),
          )
          .returning();
  return rows.length ? 'ok' : 'conflict';
}

export async function changeCommunications(
  options: Options & { change: unknown },
): Promise<PlannerResult> {
  const parsed = communicationSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const change = parsed.data;
  const { churchId, userId } = options;
  return await options.db.transaction(async (db) => {
    const scope = { db, churchId };
    const data = await audience(scope, 'assignment');
    const actor = data.accounts.get(userId);
    if (!actor) {
      return 'unavailable';
    }
    const owner = { churchId, ...identity(actor) };
    switch (change.type) {
      case 'preferences': {
        const values = { ...owner, settings: change.preferences };
        await db
          .insert(preference)
          .values(values)
          .onConflictDoUpdate({ target: [preference.churchId, preference.userId], set: values });
        return 'ok';
      }
      case 'subscribe': {
        const values = { ...owner, id: crypto.randomUUID(), ...change.device };
        const added = await db
          .insert(device)
          .values(values)
          .onConflictDoUpdate({
            target: [device.churchId, device.endpoint],
            set: { membership: owner.membership, keys: values.keys },
            setWhere: eq(device.userId, userId),
          })
          .returning({ id: device.id });
        return added.length ? 'ok' : 'conflict';
      }
      case 'unsubscribe': {
        await db
          .delete(device)
          .where(
            and(
              eq(device.churchId, churchId),
              eq(device.userId, userId),
              change.endpoint ? eq(device.endpoint, change.endpoint) : undefined,
            ),
          );
        return 'ok';
      }
      case 'rule': {
        return manages(data, change.rule.teamId, actor)
          ? await saveRule(scope, actor, change.rule)
          : 'unavailable';
      }
      case 'chat':
      case 'broadcast': {
        const { teamId, nonce, body } = change;
        const team = data.teams.get(teamId);
        const chat = change.type === 'chat';
        if (!team || !(chat ? member(data, teamId, userId) : manages(data, teamId, actor))) {
          return 'unavailable';
        }
        const entries = team.members.flatMap((entry) => {
          const person = data.accounts.get(entry.userId);
          if (!person || !entry.active) {
            return [];
          }
          return [
            {
              person,
              event: JSON.stringify([change.type, userId, nonce]),
              scope: { teamId, actor: identity(actor) },
              silent: person === actor,
              content: {
                kind: chat ? ('chat' as const) : ('message' as const),
                body,
                name: actor.name,
                team: team.name,
              },
            },
          ];
        });
        if (!entries.length) {
          return 'invalid';
        }
        await enqueue(scope, entries);
        return 'ok';
      }
      default: {
        return 'invalid';
      }
    }
  });
}
