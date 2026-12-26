import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NoticeContent, NoticeKind, NotificationPreferences } from '../../contracts';
import { permitsType, canAssignPosition, canSendForPosition } from '../../permissions';
import {
  plannerCommunicationRuleTable as rule,
  plannerDeviceTable as device,
  plannerDeliveryTable as delivery,
  plannerNoticeTable as notice,
  plannerOutboxTable as outbox,
  plannerPreferenceTable as preference,
} from '../index';
import type { NoticeScope } from '../schema/PlannerNotice';
import { digest } from './Digest';
import { ministries, staffingAccess } from './Ministries';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, roster } from './Volunteers';

export type Account = NonNullable<ReturnType<Awaited<ReturnType<typeof roster>>['get']>>;
export type Notice = typeof notice.$inferSelect;
export type Recipient = Pick<Account, 'userId' | 'membership'>;
export type Audience = Awaited<ReturnType<typeof audience>>;

export async function audience(scope: ChurchScope, lock?: 'assignment' | 'dispatch') {
  const accounts = await roster({ ...scope, lock });
  const teams = await ministries({
    db: scope.db,
    churchId: scope.churchId,
    accounts,
    lock: lock && 'share',
  });
  const rules = await scope.db.select().from(rule).where(eq(rule.churchId, scope.churchId));
  return { accounts, teams, rules: new Map(rules.map((row) => [row.teamId, row])) };
}

export function identity(person: Recipient) {
  return { userId: person.userId, membership: person.membership };
}

export function scheduledVolunteer(options: {
  row: PositionRow;
  owner?: Account;
  access: ReturnType<typeof staffingAccess>;
}) {
  const { row, owner, access } = options;
  // An accepted duty survives changes to the volunteer's team qualifications.
  const filled =
    owner &&
    row.status !== 'declined' &&
    (row.status === 'accepted' || access.eligible(owner.userId));
  return filled ? owner : undefined;
}

export function member(data: Audience, teamId: string, userId: string) {
  return data.teams.get(teamId)?.members.find((entry) => entry.active && entry.userId === userId);
}

export function manages(data: Audience, teamId: string, actor: Account) {
  return (
    (!actor.rights.restriction ||
      Boolean(
        teamId &&
        data.teams.get(teamId)?.serviceTypeIds.length &&
        data.teams.get(teamId)?.serviceTypeIds.every((id) => permitsType(actor.rights, id)),
      )) &&
    (!teamId || data.teams.has(teamId)) &&
    canSendForPosition(actor.rights, member(data, teamId, actor.userId)?.leader)
  );
}

export function canReopen(data: Audience, teamId: string, actor: Account) {
  return Boolean(
    teamId &&
    manages(data, teamId, actor) &&
    canAssignPosition(actor.rights, member(data, teamId, actor.userId)?.leader),
  );
}

export function declineAuthor(data: Audience, saved: typeof rule.$inferSelect) {
  const policy = saved.declinePolicy;
  const author = policy && assignee(policy, data.accounts);
  return author && canReopen(data, saved.teamId, author) ? author : undefined;
}

export function leads(data: Audience, row: PositionRow, serviceTypeId: string, person: Account) {
  const access = staffingAccess({
    teams: data.teams,
    target: row,
    serviceTypeId,
    userId: person.userId,
  });
  return (
    permitsType(person.rights, serviceTypeId) &&
    (person.rights.canSendRequests || (person.rights.canViewTeam && access.led))
  );
}

export function defaults(locale: string): NotificationPreferences {
  return {
    locale,
    email: true,
    reminders: true,
    leaders: true,
    changes: true,
    messages: true,
    chat: false,
  };
}

export async function preferences(scope: ChurchScope, person: Recipient) {
  const [row] = await scope.db
    .select()
    .from(preference)
    .where(
      and(
        eq(preference.churchId, scope.churchId),
        eq(preference.userId, person.userId),
        eq(preference.membership, person.membership),
      ),
    );
  return row?.settings;
}

export function subscribed(kind: NoticeKind, prefs: NotificationPreferences) {
  switch (kind) {
    case 'substitute':
    case 'reconfirm':
    case 'request': {
      return true;
    }
    case 'reminder':
    case 'service':
    case 'rehearsal': {
      return prefs.reminders;
    }
    case 'replaced':
    case 'accepted':
    case 'declined':
    case 'unfilled':
    case 'unconfirmed': {
      return prefs.leaders;
    }
    case 'passed':
    case 'covered':
    case 'rescheduled':
    case 'publication':
    case 'cancellation': {
      return prefs.changes;
    }
    case 'signup':
    case 'message': {
      return prefs.messages;
    }
    case 'chat': {
      return prefs.chat;
    }
    default: {
      return false;
    }
  }
}

export type Enqueue = {
  person: Recipient;
  event: string;
  scope: NoticeScope;
  content: NoticeContent;
  skipEmail?: boolean;
  silent?: boolean;
};

async function storeNotices(scope: ChurchScope, records: (typeof notice.$inferInsert)[]) {
  const insert = scope.db.insert(notice).values(records);
  const fields = { id: notice.id, userId: notice.userId };
  if (!records.every((record) => record.scope.slotId)) {
    return await insert.onConflictDoNothing().returning(fields);
  }

  // A narrower window or a filled vacancy can reopen days later. A removed device
  // must not keep renewing the notice, and active retries retain their original expiry.
  const retired = sql`(
    select bool_and(${outbox.availableAt} is null)
       and bool_or(${outbox.outcome} = 'superseded' and ${outbox.payloadDigest} is null
         and (${outbox.channel} = 'email' or exists (
           select from ${device} where ${device.id} = ${outbox.channel}
             and ${device.membership} = ${notice.membership}
         )))
    from ${outbox} where ${outbox.noticeId} = ${notice.id}
  )`;
  // A gap can return under the same rule after the original alert was superseded.
  const currentVersion = sql`(${notice.scope}->>'ruleVersion')::int`;
  const incomingVersion = sql`(excluded.scope->>'ruleVersion')::int`;
  const saved = await insert
    .onConflictDoUpdate({
      target: [notice.churchId, notice.userId, notice.event],
      set: {
        scope: sql`excluded.scope`,
        content: sql`excluded.content`,
        createdAt: sql`case when ${retired} then excluded.created_at else ${notice.createdAt} end`,
      },
      setWhere: sql`${currentVersion} < ${incomingVersion} or (
        ${currentVersion} = ${incomingVersion}
        and excluded.content->>'kind' in ('unfilled', 'unconfirmed') and ${retired}
      )`,
    })
    .returning(fields);
  const ids = new Set(records.map((record) => record.id));
  const renewed = saved.filter((row) => !ids.has(row.id));
  if (renewed.length) {
    // Keep channel IDs and never replay a payload that may have reached a provider.
    await scope.db
      .update(outbox)
      .set({ outcome: 'queued', availableAt: sql`now()` })
      .where(
        and(
          inArray(
            outbox.noticeId,
            renewed.map((row) => row.id),
          ),
          inArray(outbox.outcome, ['superseded', 'sending']),
          isNull(outbox.payloadDigest),
        ),
      );
  }
  return saved.filter((row) => ids.has(row.id));
}

// The inbox and its channel jobs commit together. Event identity survives repeated scheduler runs.
export async function enqueue(scope: ChurchScope, entries: Enqueue[]) {
  if (!entries.length) {
    return;
  }
  const { db, churchId } = scope;
  const rows = new Map<string, Enqueue>();
  const records = await Promise.all(
    entries.map(async (entry) => {
      const id = crypto.randomUUID();
      rows.set(id, entry);
      return {
        id,
        churchId,
        ...identity(entry.person),
        event: await digest(JSON.stringify([entry.person.membership, entry.event])),
        content: entry.content,
        scope: entry.scope,
      };
    }),
  );
  const added = await storeNotices(scope, records);
  if (!added.length) {
    return;
  }
  const ids = [...new Set(added.map((row) => row.userId))];
  const devices = await db
    .select({ id: device.id, userId: device.userId, membership: device.membership })
    .from(device)
    .where(and(eq(device.churchId, churchId), inArray(device.userId, ids)));
  const settings = await db
    .select()
    .from(preference)
    .where(and(eq(preference.churchId, churchId), inArray(preference.userId, ids)));
  const muted: string[] = [];
  const jobs = added.flatMap(({ id, userId }) => {
    const entry = rows.get(id);
    if (!entry || entry.silent) {
      return [];
    }
    const current = (row: Recipient) =>
      row.userId === userId && row.membership === entry.person.membership;
    const prefs = settings.find(current)?.settings ?? defaults('en');
    if (!subscribed(entry.content.kind, prefs)) {
      return [];
    }
    const channels = devices.filter(current).map((row) => row.id);
    if (prefs.email && !entry.skipEmail) {
      channels.push('email');
    } else if (
      !entry.skipEmail &&
      (entry.content.kind === 'request' || entry.content.kind === 'reconfirm')
    ) {
      muted.push(
        ...(entry.scope.positions?.flatMap((slot) => (slot.requestId ? [slot.requestId] : [])) ??
          []),
      );
    }
    return channels.map((channel) => ({ id: crypto.randomUUID(), noticeId: id, channel }));
  });
  if (muted.length) {
    await db
      .update(delivery)
      .set({ outcome: 'muted' })
      .where(
        and(
          eq(delivery.churchId, churchId),
          eq(delivery.outcome, 'queued'),
          inArray(delivery.requestId, muted),
        ),
      );
  }
  if (jobs.length) {
    await db.insert(outbox).values(jobs);
  }
}
