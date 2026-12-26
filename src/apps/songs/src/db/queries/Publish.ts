import { userTable } from '@sundae/app-users/db';
import type { DbExecutor } from '@sundae/libs/db';
import { and, eq, ne, sql } from 'drizzle-orm';
import { chartMetadata, revisionCcli } from '../../ChartFile';
import type { SongEdit, SongFields } from '../../contracts';
import { searchText } from '../../Search';
import {
  songArrangementTable as arrangement,
  songRevisionTable as revision,
  songTable as song,
} from '../index';

function details(fields: SongFields) {
  const { title, artist, writer, credits, language, source } = fields;
  return { title, artist, writer, credits, language, source, ccli: revisionCcli(fields) };
}

async function currentCharts(options: { db: DbExecutor; churchId: string; songId: string }) {
  const { db, churchId, songId } = options;
  return await db
    .select({
      id: arrangement.id,
      fields: revision.fields,
      revision: arrangement.revision,
    })
    .from(arrangement)
    .innerJoin(
      revision,
      and(
        eq(revision.churchId, arrangement.churchId),
        eq(revision.arrangementId, arrangement.id),
        eq(revision.revision, arrangement.revision),
      ),
    )
    .where(and(eq(arrangement.churchId, churchId), eq(arrangement.songId, songId)));
}

// Every arrangement shares the parent version. When shared credits change, publish matching
// revisions of the siblings too so every reference still resolves to one complete snapshot.
function nextCharts(options: {
  current: Awaited<ReturnType<typeof currentCharts>>;
  id: string;
  fields: SongFields;
}) {
  const { id, fields, current } = options;
  const previous = current.find((item) => item.id === id);
  const original = previous?.fields ?? current[0]?.fields;
  const originalCcli = original && revisionCcli(original);
  const shared = details(fields);
  shared.ccli ??= originalCcli;
  const charts = [
    { id, fields: { ...fields, ...shared }, revision: (previous?.revision ?? 0) + 1 },
  ];
  if (
    original &&
    (original.title !== shared.title ||
      original.writer !== shared.writer ||
      original.artist !== shared.artist ||
      original.credits !== shared.credits ||
      (originalCcli ?? '') !== (shared.ccli ?? '') ||
      original.language !== shared.language ||
      original.source !== shared.source)
  ) {
    for (const item of current) {
      if (item.id !== id) {
        charts.push({
          ...item,
          fields: { ...item.fields, ...shared },
          revision: item.revision + 1,
        });
      }
    }
  }
  return charts;
}

export async function publish(options: {
  db: DbExecutor;
  churchId: string;
  userId: string;
  edit: SongEdit;
}) {
  const { db, churchId, userId, edit } = options;
  const { id, songId, version, ...fields } = edit;
  const [author] = await db
    .select({ name: userTable.name })
    .from(userTable)
    .where(eq(userTable.id, userId));
  if (!author) {
    return 'unavailable';
  }

  if (version === 0) {
    await db.insert(song).values({ churchId, id: songId, ...details(fields) });
  } else {
    const [updated] = await db
      .update(song)
      .set({ ...details(fields), version: version + 1 })
      .where(
        and(
          eq(song.churchId, churchId),
          eq(song.id, songId),
          eq(song.version, version),
          eq(song.archived, false),
        ),
      )
      .returning({ id: song.id });
    if (!updated) {
      return 'conflict';
    }
  }

  const current = version ? await currentCharts({ db, churchId, songId }) : [];
  const charts = nextCharts({ current, id, fields });
  const selected = current.find((item) => item.id === id);
  const writeArrangement = selected
    ? db
        .update(arrangement)
        .set({ name: fields.arrangement, revision: selected.revision + 1 })
        .where(
          and(
            eq(arrangement.churchId, churchId),
            eq(arrangement.songId, songId),
            eq(arrangement.id, id),
          ),
        )
    : db
        .insert(arrangement)
        .values({ churchId, songId, id, name: fields.arrangement, revision: 1 });
  await writeArrangement;
  if (charts.length > 1) {
    await db
      .update(arrangement)
      .set({ revision: sql`${arrangement.revision} + 1` })
      .where(
        and(
          eq(arrangement.churchId, churchId),
          eq(arrangement.songId, songId),
          ne(arrangement.id, id),
        ),
      );
  }
  await db.insert(revision).values(
    charts.map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      churchId,
      arrangementId: item.id,
      search: searchText(item.fields),
      tags: chartMetadata(item.fields.chart).tags,
      authorId: userId,
      publishedBy: author.name,
    })),
  );
  return 'ok';
}
