import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { maxAnnotations } from '../../Annotations';
import { chartSections } from '../../Chart';
import { annotationEditSchema } from '../../validations';
import {
  songAnnotationTable as annotation,
  songAttachmentTable as attachment,
  songRevisionTable as revision,
} from '../index';
import { canReadChart } from './CanReadChart';

type Reader = { churchId: string; userId: string };

export function ownedAnnotations(reader: Reader, revisions: string[]) {
  return and(
    eq(annotation.churchId, reader.churchId),
    eq(annotation.userId, reader.userId),
    inArray(annotation.revisionId, revisions),
  );
}

// Only call with revisions already resolved for this reader.
export async function readAnnotations(db: DbExecutor, options: Reader & { revisions: string[] }) {
  if (!options.revisions.length) {
    return [];
  }
  return await db
    .select({
      id: annotation.id,
      revisionId: annotation.revisionId,
      token: annotation.token,
      mark: annotation.mark,
    })
    .from(annotation)
    .where(ownedAnnotations(options, options.revisions))
    .orderBy(annotation.id);
}

export async function saveAnnotation(
  options: Reader & {
    db: Database;
    canEdit: boolean;
    edit: unknown;
  },
) {
  const parsed = annotationEditSchema.safeParse(options.edit);
  if (!parsed.success) {
    return 'invalid';
  }
  const { churchId, userId } = options;
  const { id, token, previous, chart, mark } = parsed.data;
  const { revisionId } = chart;
  return await options.db.transaction(async (db) => {
    if (!(await canReadChart({ ...options, db, chart }))) {
      return 'unavailable';
    }
    // Serialize the per-reader limit and the compare-and-swap, including first writes.
    // A personal mark leaves the revision's key alone, so take the weaker lock and
    // let attachments and usage keep referencing it while one reader saves.
    const [row] = await db
      .select({ source: sql<string>`${revision.fields}->>'chart'` })
      .from(revision)
      .where(and(eq(revision.churchId, churchId), eq(revision.id, revisionId)))
      .for('no key update');
    if (!row) {
      return 'unavailable';
    }
    const owned = ownedAnnotations(options, [revisionId]);
    const target = and(owned, eq(annotation.id, id));
    const [existing] = await db.select({ token: annotation.token }).from(annotation).where(target);
    // Replaying a queued write after losing its response is safe.
    if (existing?.token === token || (!existing && !mark)) {
      return 'ok';
    }
    if ((existing?.token ?? null) !== previous) {
      return 'conflict';
    }
    if (!mark) {
      await db.delete(annotation).where(target);
      return 'ok';
    }

    const attachmentId = mark.kind === 'note' ? null : mark.attachmentId;
    if (attachmentId) {
      const [file] = await db
        .select({ source: attachment.source })
        .from(attachment)
        .where(
          and(
            eq(attachment.churchId, churchId),
            eq(attachment.revisionId, revisionId),
            eq(attachment.id, attachmentId),
          ),
        )
        .for('key share');
      if (file?.source.kind !== 'pdf') {
        return 'invalid';
      }
    } else if (
      mark.kind === 'note' &&
      mark.section !== null &&
      !chartSections(row.source)[mark.section]
    ) {
      return 'invalid';
    }
    const values = { attachmentId, token, mark };
    if (existing) {
      await db.update(annotation).set(values).where(target);
    } else {
      if ((await db.$count(annotation, owned)) >= maxAnnotations) {
        return 'invalid';
      }
      await db.insert(annotation).values({ churchId, userId, revisionId, id, ...values });
    }
    return 'ok';
  });
}
