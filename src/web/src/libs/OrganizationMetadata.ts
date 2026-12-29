import * as z from 'zod';

const metadataSchema = z.record(z.string(), z.unknown());

/** Settings an organization keeps in its metadata rather than in a column of its own. */
export type OrganizationPreferences = { timeZone: string; weekStart: 'sunday' | 'monday' };

/**
 * Reads an organization's metadata, which Better Auth hands back as an object
 * in the browser and stores as JSON text in the row.
 * @param value - Metadata as it arrived.
 * @returns The metadata, or an empty object when there is none to read.
 */
export const readOrganizationMetadata = (value: unknown): Record<string, unknown> => {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : (value ?? {});
  return metadataSchema.parse(parsed);
};

/**
 * Picks the regional settings out of an organization's metadata, falling back
 * to what an organization that has never saved them behaves like.
 * @param metadata - Metadata to read.
 * @returns The zone and the first day of the week.
 */
export const readOrganizationPreferences = (
  metadata: Record<string, unknown>,
): OrganizationPreferences => ({
  timeZone: typeof metadata.timeZone === 'string' ? metadata.timeZone : 'UTC',
  weekStart: metadata.weekStart === 'monday' ? 'monday' : 'sunday',
});
