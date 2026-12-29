import { findChurchAccess } from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import type { Database, DbExecutor } from '@sundae/libs/db';
import type { AppDefinition } from '@sundae/libs/registry';
import { and, eq, gt, sql } from 'drizzle-orm';
import { chartSections } from '../../Chart';
import type { SessionRequest, SessionResult, StagePosition } from '../../contracts';
import { songsLibraryAccess } from '../../permissions';
import { sessionRequestSchema } from '../../validations';
import {
  songCollectionEntryTable as entry,
  songCollectionTable as collection,
  songRevisionTable as revision,
  songSessionTable as session,
} from '../index';

type Scope = { db: DbExecutor; churchId: string; userId: string; apps: readonly AppDefinition[] };
type Target = Scope & { collectionId: string; version: number };

function shared(target: Target) {
  return and(
    eq(collection.churchId, target.churchId),
    eq(collection.id, target.collectionId),
    eq(collection.isPublic, true),
  );
}

function unexpired(target: Target) {
  return and(
    eq(session.churchId, target.churchId),
    eq(session.collectionId, target.collectionId),
    eq(session.version, target.version),
    gt(session.expiresAt, sql`now()`),
  );
}

async function active(target: Target, candidate: typeof session.$inferSelect | null | undefined) {
  if (!candidate) {
    return null;
  }
  const leader = await findChurchAccess({ ...target, userId: candidate.leaderId });
  if (!leader) {
    return null;
  }
  const permissions = permissionsForChurchRole({ ...leader, apps: target.apps });
  return songsLibraryAccess(permissions)?.canEdit ? candidate : null;
}

// Check sharing, version and position in a single snapshot, even during an edit.
async function readSession(target: Target, sessionId?: string): Promise<SessionResult> {
  const [row] = await target.db
    .select({ version: collection.version, candidate: session })
    .from(collection)
    .leftJoin(session, unexpired(target))
    .where(shared(target));
  if (!row) {
    return { status: 'unavailable' };
  }
  if (row.version !== target.version) {
    return { status: 'stale' };
  }
  const live = await active(target, row.candidate);
  if (!live || (sessionId && live.id !== sessionId)) {
    return { status: 'ended' };
  }
  return {
    status: 'live',
    sessionId: live.id,
    position: { id: live.entryId, occurrence: live.occurrence ?? undefined },
  };
}

async function validPosition(target: Target, position: StagePosition) {
  const [pin] = await target.db
    .select({
      sequence: entry.sequence,
      chart: sql<string>`${revision.fields}->>'chart'`,
    })
    .from(entry)
    .innerJoin(
      revision,
      and(eq(revision.churchId, entry.churchId), eq(revision.id, entry.revisionId)),
    )
    .where(
      and(
        eq(entry.churchId, target.churchId),
        eq(entry.collectionId, target.collectionId),
        eq(entry.id, position.id),
      ),
    );
  return (
    !!pin &&
    (position.occurrence === undefined ||
      position.occurrence < (pin.sequence?.length ?? chartSections(pin.chart).length))
  );
}

async function writeSession(
  target: Target,
  request: Exclude<SessionRequest, { type: 'read' }>,
): Promise<SessionResult> {
  const { db, churchId, collectionId, version, userId } = target;
  // Serialize starts and cues against edits, including a change back to private.
  const [current] = await db
    .select({ version: collection.version })
    .from(collection)
    .where(shared(target))
    .for('update');
  if (!current) {
    return { status: 'unavailable' };
  }
  if (current.version !== version) {
    return { status: 'stale' };
  }
  const [candidate] = await db.select().from(session).where(unexpired(target));
  const live = await active(target, candidate);
  const owner = and(eq(session.churchId, churchId), eq(session.collectionId, collectionId));
  if (request.type === 'start') {
    if (live) {
      return { status: 'busy' };
    }
  } else {
    if (!live || live.id !== request.sessionId) {
      return { status: 'ended' };
    }
    if (live.leaderId !== userId) {
      return { status: 'denied' };
    }
    if (request.type === 'end') {
      await db.delete(session).where(owner);
      return { status: 'ended' };
    }
    if (request.serial <= live.serial) {
      return { status: 'stale' };
    }
  }

  const { position } = request;
  // A heartbeat repeats the last validated position of this immutable version.
  if (
    (live?.entryId !== position.id || (live.occurrence ?? undefined) !== position.occurrence) &&
    !(await validPosition(target, position))
  ) {
    return { status: 'invalid' };
  }
  const id = live?.id ?? crypto.randomUUID();
  const values = {
    version,
    id,
    leaderId: userId,
    serial: request.type === 'start' ? 0 : request.serial,
    entryId: position.id,
    occurrence: position.occurrence ?? null,
    expiresAt: sql`now() + interval '20 seconds'`,
  };
  await db
    .insert(session)
    .values({ churchId, collectionId, ...values })
    .onConflictDoUpdate({ target: [session.churchId, session.collectionId], set: values });
  return { status: 'live', sessionId: id, position };
}

/**
 * Resolves a stage request after the host verifies Songs access for this account and church.
 * @param options - Database, verified membership, enabled apps, write permission and untrusted request.
 * @returns The current position or the reason the device cannot synchronize.
 */
export async function syncSession(options: {
  db: Database;
  churchId: string;
  userId: string;
  apps: readonly AppDefinition[];
  canEdit: boolean;
  request: unknown;
}): Promise<SessionResult> {
  const parsed = sessionRequestSchema.safeParse(options.request);
  if (!parsed.success) {
    return { status: 'invalid' };
  }
  const request = parsed.data;
  const { collectionId, version } = request;
  const target = { ...options, collectionId, version };
  if (request.type === 'read') {
    return await readSession(target, request.sessionId);
  }
  if (!options.canEdit) {
    return { status: 'denied' };
  }
  return await options.db.transaction(async (db) => await writeSession({ ...target, db }, request));
}
