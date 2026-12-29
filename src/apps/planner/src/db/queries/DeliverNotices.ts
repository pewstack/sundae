import { churchTable } from '@sundae/app-churches/db';
import { organizationTable } from '@sundae/app-organizations/db';
import type { Database } from '@sundae/libs/db';
import { and, eq, inArray, lte } from 'drizzle-orm';
import type {
  DeliveryState,
  DeviceSubscription,
  Dispatch,
  InboxEntry,
  ScheduleEmail,
} from '../../contracts';
import { pushEndpoint } from '../../validations/Communication';
import {
  plannerDeliveryTable as delivery,
  plannerDeviceTable as device,
  plannerNoticeTable as notice,
  plannerOutboxTable as outbox,
} from '../index';
import { digest } from './Digest';
import { visibleNotices } from './NoticeAccess';
import { audience, defaults, preferences, subscribed } from './Notices';
import type { Notice } from './Notices';
import type { ChurchScope } from './Volunteers';
import { assignee } from './Volunteers';

type Job = typeof outbox.$inferSelect;
type Work = { job: Job; item: Notice; organizationSlug: string; churchSlug: string };
type Render = (input: {
  entry: InboxEntry;
  locale: string;
  organizationSlug: string;
  churchSlug: string;
}) => Promise<{ email: ScheduleEmail; title: string; link: string }>;
type Options = {
  db: Database;
  now?: number;
  limit?: number;
  defaultLocale: string;
  render: Render;
  dispatch: Dispatch;
  push: (input: {
    device: DeviceSubscription;
    title: string;
    link: string;
    id: string;
  }) => Promise<'sent' | 'failed' | 'gone' | 'unconfigured'>;
};

const minute = 60_000;
const maxAge = 23 * 60 * minute;

function owns(job: Job) {
  return and(
    eq(outbox.id, job.id),
    eq(outbox.attempts, job.attempts),
    eq(outbox.outcome, 'sending'),
  );
}

async function claim(db: Database, now: number) {
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        job: outbox,
        item: notice,
        organizationSlug: organizationTable.slug,
        churchSlug: churchTable.slug,
      })
      .from(outbox)
      .innerJoin(notice, eq(notice.id, outbox.noticeId))
      .innerJoin(churchTable, eq(churchTable.id, notice.churchId))
      .innerJoin(organizationTable, eq(organizationTable.id, churchTable.organizationId))
      .where(lte(outbox.availableAt, new Date(now)))
      .orderBy(outbox.availableAt, outbox.id)
      .limit(1)
      .for('update', { of: outbox, skipLocked: true });
    if (!row) {
      return null;
    }
    const [job] = await tx
      .update(outbox)
      .set({
        attempts: row.job.attempts + 1,
        outcome: 'sending',
        availableAt: new Date(now + 2 * minute),
      })
      .where(eq(outbox.id, row.job.id))
      .returning();
    return job && { ...row, job };
  });
}

async function finishRequests(
  scope: ChurchScope,
  options: { positions: Notice['scope']['positions']; outcome: DeliveryState },
) {
  const ids = options.positions?.flatMap((ref) => (ref.requestId ? [ref.requestId] : [])) ?? [];
  await scope.db
    .update(delivery)
    .set({ outcome: options.outcome })
    .where(
      and(
        eq(delivery.churchId, scope.churchId),
        inArray(delivery.requestId, ids),
        eq(delivery.outcome, 'queued'),
      ),
    );
}

async function authorize(options: Options, work: Work) {
  const { job, item, organizationSlug, churchSlug } = work;
  const { churchId } = item;
  const now = options.now ?? Date.now();
  if (now - item.createdAt.getTime() >= maxAge || job.attempts > 6) {
    return 'failed';
  }
  return await options.db.transaction(async (db) => {
    const scope = { db, churchId };
    const data = await audience(scope, 'dispatch');
    const person = assignee(item, data.accounts);
    if (!person) {
      return 'superseded' as const;
    }
    const [visible] = await visibleNotices(scope, {
      data,
      person,
      items: [item],
      now,
      dispatch: true,
    });
    if (!visible) {
      return 'superseded' as const;
    }
    const [current] = await db.select().from(outbox).where(owns(job)).for('update');
    if (!current) {
      return 'superseded' as const;
    }
    const { entry, superseded } = visible;
    const email = job.channel === 'email';
    if (email && superseded) {
      // Only queued requests receive the channel outcome when the worker finishes.
      await finishRequests(scope, { positions: superseded, outcome: 'superseded' });
    }
    const prefs = (await preferences(scope, person)) ?? defaults(options.defaultLocale);
    if (!subscribed(item.content.kind, prefs) || (email && !prefs.email)) {
      return 'muted' as const;
    }
    if (email && !person.verifiedEmail) {
      return 'unverified' as const;
    }
    const [subscription] = email
      ? []
      : await db
          .select({ endpoint: device.endpoint, keys: device.keys })
          .from(device)
          .where(
            and(
              eq(device.churchId, churchId),
              eq(device.userId, item.userId),
              eq(device.membership, item.membership),
              eq(device.id, job.channel),
            ),
          );
    if (!email && !pushEndpoint.safeParse(subscription?.endpoint).success) {
      return 'superseded' as const;
    }
    const { locale } = prefs;
    const rendered = await options.render({ entry, locale, organizationSlug, churchSlug });
    const to = person.verifiedEmail ?? '';
    const payloadDigest = await digest(
      JSON.stringify(email ? [to, rendered.email] : [subscription, rendered.title, rendered.link]),
    );
    if (!current.payloadDigest) {
      await db.update(outbox).set({ payloadDigest }).where(owns(job));
    } else if (current.payloadDigest !== payloadDigest) {
      return 'superseded' as const;
    }
    return { subscription, rendered, to, locale };
  });
}

type Outcome = 'gone' | DeliveryState | { outcome: 'failed'; retryAt: Date };

async function send(options: Options, work: Work): Promise<Outcome> {
  const payload = await authorize(options, work);
  if (typeof payload === 'string') {
    return payload;
  }
  const { subscription, rendered, to, locale } = payload;
  const { id } = work.job;
  if (subscription) {
    return await options.push({
      device: subscription,
      title: rendered.title,
      link: rendered.link,
      id,
    });
  }
  let stopped: DeliveryState | undefined;
  const result = await options.dispatch(
    {
      to,
      locale,
      email: rendered.email,
      idempotencyKey: id,
      reminder: ['service', 'rehearsal', 'reminder'].includes(work.item.content.kind),
    },
    async () => {
      const fresh = await authorize(options, work);
      if (typeof fresh === 'string') {
        stopped = fresh;
        return false;
      }
      return true;
    },
  );
  return stopped ?? result;
}

async function finish(options: Options, work: Work, result: Outcome) {
  const { job, item } = work;
  const now = options.now ?? Date.now();
  const outcome = typeof result === 'string' ? result : result.outcome;
  const retry = Math.max(
    now + minute * 5 ** (job.attempts - 1),
    typeof result === 'string' ? 0 : result.retryAt.getTime(),
  );
  const again =
    outcome === 'failed' && job.attempts < 6 && retry - item.createdAt.getTime() < maxAge;
  await options.db.transaction(async (db) => {
    const updated = await db
      .update(outbox)
      .set({ outcome, availableAt: again ? new Date(retry) : null })
      .where(owns(job))
      .returning({ id: outbox.id });
    if (!updated.length) {
      return;
    }
    if (outcome === 'gone') {
      await db
        .delete(device)
        .where(
          and(
            eq(device.churchId, item.churchId),
            eq(device.id, job.channel),
            eq(device.userId, item.userId),
          ),
        );
    } else if (
      job.channel === 'email' &&
      (item.content.kind === 'request' || item.content.kind === 'reconfirm') &&
      !again
    ) {
      await finishRequests(
        { db, churchId: item.churchId },
        { positions: item.scope.positions, outcome },
      );
    }
  });
  return again ? 'retry' : outcome;
}

async function processNext(options: Options) {
  const work = await claim(options.db, options.now ?? Date.now());
  if (!work) {
    return null;
  }
  const result = await send(options, work).catch(() => 'failed' as const);
  return await finish(options, work, result);
}

/**
 * Claims one channel at a time and releases database locks before network I/O.
 * @param options - Database, clock and channel transports.
 * @returns Counts by outcome without identifiers or message content.
 */
export async function deliverNotifications(options: Options) {
  const counts: Record<string, number> = {};
  for (let index = 0; index < (options.limit ?? 50); index += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Claim the next lease only once the transport is free.
    const outcome = await processNext(options);
    if (outcome === null) {
      break;
    }
    if (outcome) {
      counts[outcome] = (counts[outcome] ?? 0) + 1;
    }
  }
  return counts;
}
