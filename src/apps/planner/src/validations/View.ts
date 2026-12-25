import * as z from 'zod';
import type { OverviewReturn, OverviewView, PlannerView } from '../contracts';
import { dayOffset } from '../Schedule';

const id = z.uuid();
const date = z.iso.date().refine((value) => !value.startsWith('0000'));
const filter = z
  .string()
  .max(160)
  .refine((value) => value.isWellFormed() && !/\p{Cc}/u.test(value))
  .trim()
  .min(1);

export const overviewSchema = z.strictObject({
  layoutId: id.optional(),
  column: id.optional(),
  from: date.optional(),
  to: date.optional(),
  serviceTypeId: id.optional(),
  compare: z.boolean().optional(),
  series: filter.optional(),
  season: filter.optional(),
}) satisfies z.ZodType<OverviewView>;

export const overviewReturnSchema = overviewSchema
  .extend({ type: z.literal('overview'), from: date, to: date })
  .refine(
    ({ from, to }) => from <= to && dayOffset(from, to) < 366,
  ) satisfies z.ZodType<OverviewReturn>;

const view = z.strictObject({
  tab: z.enum(['upcoming', 'past', 'archived']),
  layout: z.enum(['agenda', 'calendar']).optional(),
  serviceTypeId: id.optional(),
  search: filter.optional(),
  month: z
    .string()
    .refine((month) => date.safeParse(`${month}-01`).success)
    .optional(),
  day: date.optional(),
  groupId: id.optional(),
  focusPlanId: id.optional(),
  plan: id.optional(),
  serviceId: z
    .string()
    .transform((value) => id.safeParse(value).data)
    .optional(),
  panel: z.enum(['order', 'teams', 'music', 'live', 'review']).optional(),
  itemId: id.optional(),
  positionId: id.optional(),
  returnTo: overviewReturnSchema.optional(),
  published: z.boolean().optional(),
  page: z.int().min(0).max(1_000_000),
}) satisfies z.ZodType<PlannerView>;

export const openingsViewSchema = view.pick({ month: true, page: true });

export const plannerViewSchema = view.refine((value) => {
  if (!value.plan) {
    const { serviceId, panel, itemId, positionId, returnTo } = value;
    return !serviceId && !panel && !itemId && !positionId && !returnTo;
  }
  if (value.panel === 'live') {
    return !value.itemId && !value.positionId;
  }
  if (value.panel === 'review') {
    return !value.published && !value.itemId && !value.positionId;
  }
  return value.panel === 'teams' ? !value.published && !value.itemId : !value.positionId;
});
