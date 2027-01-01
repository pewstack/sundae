import { churchOwnerType } from '@sundae/app-churches/storage';
import { organizationOwnerType } from '@sundae/app-organizations/storage';
import type { DbExecutor } from '@sundae/libs/db';
import type { AppRuntime } from '@sundae/libs/registry';
import { buildObjectKey, parseObjectKey } from '@sundae/libs/storage/keys';
import { and, eq, inArray } from 'drizzle-orm';
import { attachmentFormat, matchesFileContent } from '../../Attachments';
import { songFileResource } from '../../contracts';
import type { AttachmentChange, SongAttachment } from '../../contracts';
import { maxAttachments } from '../../Limits';
import { attachmentChangeSchema, chartTargetSchema } from '../../validations';
import {
  songArrangementTable as arrangement,
  songAttachmentTable as attachment,
  songRevisionTable as revision,
  songTable as song,
} from '../index';
import { canReadChart } from './CanReadChart';

type Scope = { organizationId: string; churchId: string };
type Editor = Scope & { runtime: AppRuntime; canEdit: boolean };

function fileKey(scope: Scope, name: string) {
  return buildObjectKey({
    owners: [
      { type: organizationOwnerType, id: scope.organizationId },
      { type: churchOwnerType, id: scope.churchId },
    ],
    resource: songFileResource,
    name,
  });
}

// Read only metadata for the exact charts the user has permission to see.
export async function readAttachments(options: {
  db: DbExecutor;
  churchId: string;
  revisionIds: string[];
}) {
  const { db, churchId, revisionIds } = options;
  const rows = await db
    .select({
      id: attachment.id,
      revisionId: attachment.revisionId,
      key: attachment.key,
      name: attachment.name,
      source: attachment.source,
    })
    .from(attachment)
    .where(and(eq(attachment.churchId, churchId), inArray(attachment.revisionId, revisionIds)))
    .orderBy(attachment.name, attachment.id);
  return Map.groupBy(rows, (item) => item.revisionId);
}

export async function canReadSongFile(options: {
  db: DbExecutor;
  churchId: string;
  userId: string;
  canEdit: boolean;
  objectKey: string;
  chart: unknown;
}) {
  const { db, churchId, objectKey } = options;
  const target = chartTargetSchema.safeParse(options.chart);
  const parts = parseObjectKey(objectKey);
  if (!target.success || parts?.resource !== songFileResource) {
    return false;
  }
  const [row] = await db
    .select({ source: attachment.source })
    .from(attachment)
    .where(
      and(
        eq(attachment.churchId, churchId),
        eq(attachment.revisionId, target.data.revisionId),
        eq(attachment.id, parts.name.split('.')[0] ?? ''),
      ),
    );
  return Boolean(
    row &&
    row.source.kind !== 'link' &&
    row.source.objectKey === objectKey &&
    (await canReadChart(options)),
  );
}

async function discardFile(editor: Editor, key: string) {
  const parts = parseObjectKey(key);
  if (parts && fileKey(editor, parts.name) === key) {
    await editor.runtime.storage.remove(key).catch(() => {
      editor.runtime.logger.warn('Could not delete a song attachment', {
        churchId: editor.churchId,
      });
    });
  }
}

function activeChart(options: { db: DbExecutor; churchId: string; revisionId: string }) {
  const { db, churchId, revisionId } = options;
  return db
    .select({ id: revision.id })
    .from(revision)
    .innerJoin(
      arrangement,
      and(eq(revision.churchId, arrangement.churchId), eq(revision.arrangementId, arrangement.id)),
    )
    .innerJoin(song, and(eq(arrangement.churchId, song.churchId), eq(arrangement.songId, song.id)))
    .where(
      and(eq(revision.churchId, churchId), eq(revision.id, revisionId), eq(song.archived, false)),
    );
}

async function removeAttachment(
  editor: Editor,
  change: Extract<AttachmentChange, { type: 'remove' }>,
) {
  const { churchId, runtime } = editor;
  const { revisionId, id } = change;
  const removed = await runtime.db.transaction(async (db) => {
    const [chart] = await activeChart({ db, churchId, revisionId }).for('update', { of: song });
    if (!chart) {
      return null;
    }
    const [row] = await db
      .delete(attachment)
      .where(
        and(
          eq(attachment.churchId, churchId),
          eq(attachment.revisionId, revisionId),
          eq(attachment.id, id),
        ),
      )
      .returning({ source: attachment.source });
    return row;
  });
  if (!removed) {
    return removed === null ? 'unavailable' : 'invalid';
  }
  // The committed deletion revokes access even if the storage backend is unavailable.
  if (removed.source.kind !== 'link') {
    await discardFile(editor, removed.source.objectKey);
  }
  return 'ok';
}

async function insertAttachment(editor: Editor, item: SongAttachment) {
  const { churchId, runtime } = editor;
  const { revisionId } = item;
  return await runtime.db.transaction(async (db) => {
    // Serialize the per-revision limit and recheck archival after a potentially slow upload.
    const [chart] = await activeChart({ db, churchId, revisionId }).for('update', { of: song });
    if (!chart) {
      return 'unavailable';
    }
    const scope = and(eq(attachment.churchId, churchId), eq(attachment.revisionId, revisionId));
    if ((await db.$count(attachment, scope)) >= maxAttachments) {
      return 'full';
    }
    await db.insert(attachment).values({ ...item, churchId });
    return 'ok';
  });
}

export async function changeSongAttachment(options: Editor & { change: unknown }) {
  if (!options.canEdit) {
    return 'unavailable';
  }
  const parsed = attachmentChangeSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const change = parsed.data;
  if (change.type === 'remove') {
    return await removeAttachment(options, change);
  }

  const { name, revisionId } = change;
  const item = { id: crypto.randomUUID(), revisionId, name, key: change.key || null };
  if (change.type === 'link') {
    return await insertAttachment(options, { ...item, source: { kind: 'link', url: change.url } });
  }

  const { churchId, runtime } = options;
  const [chart] = await activeChart({ db: runtime.db, churchId, revisionId });
  if (!chart) {
    return 'unavailable';
  }
  const format = attachmentFormat(change.file);
  const body = new Uint8Array(await change.file.arrayBuffer());
  if (!format || !matchesFileContent(body, format.extension)) {
    return 'invalid';
  }
  const objectKey = fileKey(options, `${item.id}.${format.extension}`);
  const { contentType, kind } = format;
  let saved = false;
  try {
    await runtime.storage.put({ key: objectKey, body, contentType });
    const result = await insertAttachment(options, {
      ...item,
      source: { kind, contentType, objectKey, size: body.length },
    });
    saved = result === 'ok';
    return result;
  } finally {
    if (!saved) {
      await discardFile(options, objectKey);
    }
  }
}
