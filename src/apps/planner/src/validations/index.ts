import * as z from 'zod';
import type { PlannerChange, PlannerView } from '../contracts';
import { maxDayOffset, maxTimes, timezones, validTimes } from '../Schedule';

const text = (length: number) =>
  z
    .string()
    .max(length)
    .trim()
    .refine((value) => !value.includes('\0') && value.isWellFormed());
const id = z.uuid();
const version = z.int32().nonnegative();
const target = { id, version: version.positive() };
const date = z.iso.date().refine((value) => !value.startsWith('0000'));
const time = z.iso.time({ precision: -1 });
const timezone = z.string().refine((value) => timezones.includes(value));
const venue = text(200);
const serviceType = z.strictObject({
  id,
  version,
  name: text(100).min(1),
  time,
  timezone,
  venue,
});
const slot = z.strictObject({
  id,
  kind: z.enum(['service', 'arrival', 'rehearsal']),
  time,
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
  scripture: text(500),
  notes: text(10_000),
  times: z.array(slot).min(1).max(maxTimes).refine(validTimes),
});

export const plannerChangeSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('serviceType'), serviceType }),
  z.strictObject({ type: z.literal('plan'), plan }),
  z.strictObject({ type: z.literal('copy'), ...target, date, newId: id }),
  z.strictObject({ type: z.literal('cancel'), ...target, cancelled: z.boolean() }),
  z.strictObject({ type: z.literal('archive'), ...target, archived: z.boolean() }),
]) satisfies z.ZodType<PlannerChange>;

export const plannerViewSchema = z.strictObject({
  tab: z.enum(['upcoming', 'past', 'archived']),
  serviceTypeId: id.optional(),
  plan: id.optional(),
  page: z.int().min(0).max(1_000_000),
}) satisfies z.ZodType<PlannerView>;
