import { churchTable } from '@sundae/app-churches/db';
import type { DbExecutor } from '@sundae/libs/db';
import { eq } from 'drizzle-orm';
import { localDate } from '../../Schedule';

/**
 * Anchors date ranges in the church's zone while keeping each plan on its own local date.
 * @param options Church and optional reference instant.
 * @returns The local date and instant for an existing church.
 */
export async function churchCalendar(options: { db: DbExecutor; churchId: string; now?: Date }) {
  const { db, churchId, now = new Date() } = options;
  const [church] = await db
    .select({ timezone: churchTable.timezone })
    .from(churchTable)
    .where(eq(churchTable.id, churchId));
  return church && { today: localDate(church.timezone, now), instant: now.toISOString() };
}
