import { TimezoneValidation } from '@sundae/app-churches/validations';
import * as z from 'zod';
import type { PlanChange, PlannerView } from '../contracts';
import { dateAtOffset, maxDayOffset, maxTimes, validTimes } from '../Schedule';

const valueText = z
  .string()
  .trim()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));

export const ServiceTypeValidation = z.strictObject({
  id: z.uuid(),
  version: z.int32().nonnegative(),
  name: valueText.min(1).max(100),
  venue: valueText.max(200),
  time: z.iso.time({ precision: -1 }),
  timezone: TimezoneValidation,
});

const id = z.uuid();
const version = z.int32().nonnegative();
const date = z.iso.date().refine((value) => !value.startsWith('0000'));
const time = z.iso.time({ precision: -1 });
const text = (limit: number) => valueText.max(limit);
const venue = text(200);
const timezone = TimezoneValidation;
const slot = z.strictObject({
  id,
  kind: z.enum(['service', 'arrival', 'rehearsal', 'setup', 'teardown']),
  optIn: z.boolean().optional(),
  time,
  minutes: z.int().min(1).max(1440).optional(),
  dayOffset: z.int().min(-maxDayOffset).max(maxDayOffset),
  label: text(100),
});

const plan = z.strictObject({
  id,
  version,
  serviceTypeId: id,
  date,
  timezone,
  venue,
  title: text(160),
  theme: text(200),
  series: text(160).optional(),
  season: text(160).optional(),
  speaker: text(160).optional(),
  worshipLeader: text(160).optional(),
  scripture: text(500),
  notes: text(10_000),
  times: z
    .array(
      slot.transform((entry) =>
        entry.kind === 'setup' || entry.kind === 'teardown'
          ? { ...entry, optIn: entry.optIn ?? true }
          : entry,
      ),
    )
    .min(1)
    .max(maxTimes)
    .refine(validTimes),
});

export const PlanChangeValidation = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('plan'),
    plan: plan.refine((value) =>
      value.times.every(
        (entry) => date.safeParse(dateAtOffset(value.date, entry.dayOffset)).success,
      ),
    ),
  }),
  z.strictObject({
    type: z.literal('archive'),
    id,
    version: version.positive(),
    archived: z.boolean(),
  }),
]) satisfies z.ZodType<PlanChange>;

export const PlannerViewValidation = z.strictObject({
  tab: z.enum(['upcoming', 'past', 'archived']).default('upcoming'),
  layout: z.enum(['agenda', 'calendar']).default('agenda'),
  day: date.optional(),
  serviceTypeId: id.optional(),
  plan: id.optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
}) satisfies z.ZodType<PlannerView>;
