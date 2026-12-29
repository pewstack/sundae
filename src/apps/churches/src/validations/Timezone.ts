import * as z from 'zod';

export const timezones = ['UTC', ...Intl.supportedValuesOf('timeZone')];
export const TimezoneValidation = z.string().refine((value) => timezones.includes(value));

const preferences = z.object({ timeZone: TimezoneValidation });

/**
 * Uses the organization's saved preference when a church is first created.
 * @param metadata - Saved organization preferences.
 * @returns A supported time zone or UTC.
 */
export function defaultChurchTimezone(metadata: string | null) {
  if (!metadata) {
    return 'UTC';
  }
  try {
    return preferences.safeParse(JSON.parse(metadata)).data?.timeZone ?? 'UTC';
  } catch {
    return 'UTC';
  }
}
