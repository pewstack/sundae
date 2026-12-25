import { churchTable } from '@sundae/app-churches/db';
import { churchOwnerType } from '@sundae/app-churches/storage';
import { organizationOwnerType } from '@sundae/app-organizations/storage';
import type { Database } from '@sundae/libs/db';
import type { ObjectStorage } from '@sundae/libs/storage';
import { buildObjectKey } from '@sundae/libs/storage/keys';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { MediaLibrary, MediaResult, MediaFile } from '../../contracts';
import { mediaResource } from '../../contracts/Media';
import { mediaChange, mediaFormat, mediaSearch, mediaUpload } from '../../validations/Media';
import {
  plannerFileTable as file,
  plannerAssetTable as asset,
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerTemplateTable as template,
  plannerServiceTypeTable as service,
} from '../index';
import { editAttachments, mediaManager } from './MediaPins';
import type { ChurchScope } from './Volunteers';

type Actor = { db: Database; churchId: string; userId: string };
type Writer = Actor & { storage: ObjectStorage };

function mediaKey(scope: { organizationId: string; churchId: string }, name: string) {
  return buildObjectKey({
    owners: [
      { type: organizationOwnerType, id: scope.organizationId },
      { type: churchOwnerType, id: scope.churchId },
    ],
    resource: mediaResource,
    name,
  });
}

export function describeFile(
  scope: { organizationId: string; churchId: string },
  row: typeof file.$inferSelect,
): MediaFile {
  const { id, filename, contentType, revision, size } = row;
  return { id, filename, contentType, revision, size, url: `/api/storage/${mediaKey(scope, id)}` };
}

export async function mediaOwner(scope: ChurchScope) {
  const [owner] = await scope.db
    .select({ organizationId: churchTable.organizationId, churchId: churchTable.id })
    .from(churchTable)
    .where(eq(churchTable.id, scope.churchId));
  return owner;
}

export async function searchMedia(
  options: Actor & { input: unknown },
): Promise<MediaLibrary | null> {
  const parsed = mediaSearch.safeParse(options.input);
  if (!parsed.success || !(await mediaManager(options))) {
    return null;
  }
  const owner = await mediaOwner(options);
  if (!owner) {
    return null;
  }
  const { query, page } = parsed.data;
  const limit = 20;
  const rows = await options.db
    .select({ version: file, title: asset.title })
    .from(file)
    .innerJoin(asset, and(eq(asset.churchId, file.churchId), eq(asset.id, file.assetId)))
    .where(
      and(
        eq(file.churchId, options.churchId),
        query
          ? sql`strpos(lower(${asset.title} || ' ' || ${file.filename}), lower(${query})) > 0`
          : undefined,
      ),
    )
    .orderBy(desc(file.createdAt), file.id)
    .limit(limit + 1)
    .offset(page * limit);
  return {
    results: rows.slice(0, limit).map(({ version, title }) => ({
      ...describeFile(owner, version),
      title,
      assetId: version.assetId,
      deleting: version.deleting,
    })),
    more: rows.length > limit,
  };
}

async function recordUpload(
  scope: Actor,
  input: {
    id: string;
    assetId?: string;
    filename: string;
    size: number;
    contentType: string;
    organizationId: string;
  },
): Promise<MediaResult> {
  const { churchId, userId } = scope;
  return await scope.db.transaction(async (db) => {
    const owner = await mediaOwner({ db, churchId });
    if (
      owner?.organizationId !== input.organizationId ||
      !(await mediaManager({ db, churchId, userId, lock: 'assignment' }))
    ) {
      return 'unavailable';
    }
    const { id, assetId, filename, contentType, size } = input;
    const [row] = assetId
      ? await db
          .update(asset)
          .set({ latest: sql`${asset.latest} + 1` })
          .where(and(eq(asset.churchId, churchId), eq(asset.id, assetId)))
          .returning()
      : await db
          .insert(asset)
          .values({ churchId, id: crypto.randomUUID(), title: filename, latest: 1 })
          .returning();
    if (!row) {
      return 'conflict';
    }
    await db
      .insert(file)
      .values({ churchId, id, assetId: row.id, revision: row.latest, filename, contentType, size });
    return 'ok';
  });
}

// Never hold database locks while a browser is still uploading.
export async function uploadMedia(
  options: Writer & {
    input: unknown;
    body: AsyncIterable<Uint8Array>;
  },
): Promise<MediaResult> {
  const parsed = mediaUpload.safeParse(options.input);
  if (!parsed.success) {
    return 'invalid';
  }
  const { filename, size } = parsed.data;
  const format = mediaFormat(filename);
  if (!format) {
    return 'media_format';
  }
  if (!(await mediaManager(options))) {
    return 'unavailable';
  }
  const owner = await mediaOwner(options);
  if (!owner) {
    return 'unavailable';
  }
  const id = crypto.randomUUID();
  const key = mediaKey(owner, id);
  let bytes = 0;
  let header = '';
  async function* chunks() {
    for await (const chunk of options.body) {
      bytes += chunk.length;
      if (bytes > size) {
        throw new Error('Oversized upload');
      }
      if (header.length < 16) {
        header += String.fromCodePoint(...chunk.subarray(0, 16 - header.length));
      }
      yield chunk;
    }
  }
  let result: MediaResult = 'failed';
  try {
    await options.storage.put({
      key,
      body: { chunks: chunks(), size },
      contentType: format.contentType,
      cacheControl: 'private, no-store',
    });
    if (bytes !== size || !format.matches(header)) {
      result = bytes === size ? 'media_format' : 'media_size';
    } else {
      result = await recordUpload(options, {
        ...parsed.data,
        ...owner,
        id,
        contentType: format.contentType,
      });
    }
    return result;
  } finally {
    if (result !== 'ok') {
      await options.storage.remove(key);
    }
  }
}

// Every new attachment takes a share lock on its file. Copies and publications
// retain a locked source pin until the destination commits.
async function retireFile(scope: ChurchScope, id: string): Promise<MediaResult> {
  const { db, churchId } = scope;
  const target = and(eq(file.churchId, churchId), eq(file.id, id));
  const [row] = await db.select().from(file).where(target).for('update');
  if (!row) {
    return 'conflict';
  }
  const sources = [plan, service, template, publication].map(
    (table) =>
      sql`EXISTS (SELECT 1 FROM ${table} WHERE ${table.churchId} = ${churchId}
      AND ${table.media} @> ${JSON.stringify([{ fileId: id }])}::jsonb)`,
  );
  const used = await db.execute(sql`SELECT 1 WHERE ${sql.join(sources, sql` OR `)}`);
  if (used.rows.length) {
    return 'media_used';
  }
  await db.update(file).set({ deleting: true }).where(target);
  return 'ok';
}

async function purgeFile(scope: Writer, id: string) {
  const { db, churchId } = scope;
  const owner = await mediaOwner(scope);
  if (!owner) {
    return;
  }
  await scope.storage.remove(mediaKey(owner, id));
  await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(file)
      .where(and(eq(file.churchId, churchId), eq(file.id, id), eq(file.deleting, true)))
      .returning();
    if (row) {
      const target = and(eq(asset.churchId, churchId), eq(asset.id, row.assetId));
      await tx.select().from(asset).where(target).for('update');
      await tx.delete(asset).where(
        and(
          target,
          sql`NOT EXISTS (SELECT 1 FROM ${file}
        WHERE ${file.churchId} = ${churchId} AND ${file.assetId} = ${row.assetId})`,
        ),
      );
    }
  });
}

export async function changeMedia(options: Writer & { change: unknown }): Promise<MediaResult> {
  const parsed = mediaChange.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const { churchId, userId } = options;
  const change = parsed.data;
  const result = await options.db.transaction(async (db) => {
    const scope = { db, churchId, userId };
    if ('target' in change) {
      return await editAttachments(scope, change);
    }
    const rights = await mediaManager({ ...scope, lock: 'assignment' });
    if (!rights) {
      return 'unavailable';
    }
    if (change.type === 'delete') {
      return await retireFile(scope, change.fileId);
    }
    const [row] = await db
      .update(asset)
      .set({ title: change.title })
      .where(and(eq(asset.churchId, churchId), eq(asset.id, change.assetId)))
      .returning();
    return row ? 'ok' : 'conflict';
  });
  // A failed object delete stays inaccessible and can be retried from the library.
  if (change.type === 'delete' && result === 'ok') {
    await purgeFile(options, change.fileId);
  }
  return result;
}
