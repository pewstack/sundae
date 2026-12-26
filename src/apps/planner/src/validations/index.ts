import { TimezoneValidation as timezone } from '@sundae/app-churches/validations';
import { parseKey } from '@sundae/app-songs/contracts';
import * as z from 'zod';
import type {
  AutomaticInput,
  MatrixSelection,
  PresetChange,
  MinistryChange,
  CandidateRequest,
  HistoryQuery,
  PlannerChange,
  ScheduleChange,
} from '../contracts';
import { comparisonRows, selectionLimit } from '../contracts';
import { preferenceWarnings } from '../contracts/Availability';
import { songPageSize } from '../History';
import { kinds, maxItems, placements, safeResource, sections, validPlacement } from '../Order';
import { maxDayOffset, maxTimes, validTimes } from '../Schedule';
import { positionGroup } from '../Volunteers';
import { overviewSchema } from './View';

export { overviewSchema, plannerViewSchema } from './View';

const text = (length: number) =>
  z
    .string()
    .max(length)
    .trim()
    .refine((value) => !value.includes('\0') && value.isWellFormed());
const id = z.uuid();
const version = z.int32().nonnegative();
const historyPage = z.int().min(0).max(1_000_000);
const songHistoryView = z.strictObject({
  songId: id,
  arrangementId: id.optional(),
  arrangementPage: historyPage.optional(),
  pastPage: historyPage.optional(),
  upcomingPage: historyPage.optional(),
});

export const historyQuerySchema = z.union([
  z.strictObject({
    page: historyPage,
    search: text(300),
    filter: z.enum(['all', 'introduced', 'inactive', 'upcoming']),
  }),
  songHistoryView,
  z.strictObject({
    details: z
      .array(songHistoryView)
      .min(1)
      .max(songPageSize)
      .refine((rows) => new Set(rows.map((row) => row.songId)).size === rows.length),
  }),
]) satisfies z.ZodType<HistoryQuery>;

const target = { id, version: version.positive() };
const date = z.iso.date().refine((value) => !value.startsWith('0000'));
const time = z.iso.time({ precision: -1 });
const venue = text(200);
const group = text(100).nullish().transform(positionGroup);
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

const draftSource = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('previous'), ...target }),
  z.strictObject({ kind: z.literal('template'), id }),
  z.strictObject({ kind: z.literal('blank') }),
]);
const basis = z.strictObject({
  source: draftSource,
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/u),
});
export const draftRequestSchema = z.strictObject({
  serviceTypeId: id,
  source: draftSource.optional(),
  refresh: z.boolean().optional(),
  day: date.optional(),
});

const memberId = text(255).min(1).optional();
const link = text(2048).refine(safeResource).optional();
const item = z
  .strictObject({
    id,
    kind: z.enum(kinds),
    section: z.enum(sections),
    placement: z.enum(placements).optional(),
    title: text(300),
    revisionId: id.optional(),
    key: text(20),
    positionId: id.optional(),
    memberId,
    sequence: z.array(z.int().nonnegative()).min(1).max(64).optional(),
    recording: link,
    resource: link,
    transition: text(500).optional(),
    leader: text(160),
    duration: z.int().min(0).max(59_999),
    cue: text(500),
    notes: text(2000),
    music: text(2000),
    technical: text(2000),
    serviceIds: z
      .array(id)
      .min(1)
      .max(maxTimes)
      .refine((ids) => new Set(ids).size === ids.length)
      .nullable(),
  })
  .refine(validPlacement)
  .refine(
    (entry) =>
      (entry.kind === 'placeholder' || entry.title.length > 0) &&
      (entry.kind === 'song' || (!entry.key && !entry.revisionId)) &&
      (!entry.memberId || (entry.kind === 'song' && !entry.positionId)) &&
      (entry.kind === 'song' || !entry.transition) &&
      (Boolean(entry.revisionId) || (!entry.sequence && !entry.resource && !entry.recording)) &&
      (!entry.revisionId || parseKey(entry.key) === entry.key) &&
      (entry.kind !== 'heading' || entry.duration === 0),
  );

const order = z.strictObject({
  chartDetailsHidden: z.literal(true).optional(),
  targetMinutes: z.int().min(1).max(1440).nullable(),
  items: z
    .array(item)
    .max(maxItems)
    .refine((items) => new Set(items.map((entry) => entry.id)).size === items.length),
});

export const settingsSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('access'),
    version,
    restriction: z.strictObject({
      userId: text(255).min(1),
      assignedOnly: z.boolean(),
      serviceTypeIds: z.array(id).min(1).max(500).nullable(),
    }),
  }),
  z.strictObject({
    type: z.literal('category'),
    version,
    category: z.strictObject({
      id,
      name: text(80).min(1),
      scope: z.enum(['plan', 'item', 'both']),
      archived: z.boolean(),
    }),
  }),
]);

export const plannerChangeSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('note'),
    ...target,
    settingsVersion: version,
    remove: z.boolean().optional(),
    note: z
      .strictObject({
        id,
        categoryId: id,
        itemId: id.optional(),
        text: text(2000).min(1),
        audience: z.enum(['everyone', 'team', 'private']),
        teamId: id.optional(),
      })
      .refine((value) => (value.audience === 'team') === Boolean(value.teamId)),
  }),
  z.strictObject({
    type: z.literal('publish'),
    notify: z.boolean().optional(),
    ...target,
    serviceTypeVersion: version.positive(),
    reviewedLeaders: z.array(text(160)).max(maxItems).optional(),
  }),
  z.strictObject({ type: z.literal('serviceType'), serviceType }),
  z.strictObject({
    type: z.literal('plan'),
    plan,
    basis: basis.optional(),
    review: z
      .strictObject({ token: z.string().regex(/^[a-f0-9]{64}$/u), reconfirm: z.boolean() })
      .optional(),
  }),
  z.strictObject({
    type: z.literal('appendSong'),
    ...target,
    revisionId: id,
    key: text(20).refine((value) => parseKey(value) === value),
  }),
  z.strictObject({
    type: z.literal('importCollection'),
    ...target,
    collectionId: id,
    collectionVersion: version.positive(),
  }),
  z.strictObject({
    type: z.literal('order'),
    ...target,
    order,
    repeat: z.strictObject({ source: id, copy: id }).optional(),
  }),
  z.strictObject({ type: z.literal('saveTemplate'), ...target, name: text(100).min(1) }),
  z.strictObject({ type: z.literal('useTemplate'), id, date, newId: id }),
  z.strictObject({ type: z.literal('copy'), ...target, date, newId: id }),
  z.strictObject({
    type: z.literal('cancel'),
    notify: z.boolean().optional(),
    ...target,
    cancelled: z.boolean(),
  }),
  z.strictObject({ type: z.literal('archive'), ...target, archived: z.boolean() }),
]) satisfies z.ZodType<PlannerChange>;

export const candidateRequestSchema = z.strictObject({
  ...target,
  positionId: id,
}) satisfies z.ZodType<CandidateRequest>;

const calls = z.record(id, z.boolean()).refine((value) => Object.keys(value).length <= maxTimes);
const services = {
  serviceId: id.nullable(),
  serviceIds: z
    .array(id)
    .min(2)
    .max(maxTimes)
    .refine((ids) => new Set(ids).size === ids.length)
    .optional(),
};
const monthly = z.int().min(0).max(31);
const distinct = (rows: unknown[]) => new Set(rows).size === rows.length;
const block = z
  .strictObject({
    id,
    from: date,
    through: date.nullable(),
    repeat: z.enum(['daily', 'weekly', 'fortnightly']),
    timezone,
    hours: z
      .strictObject({ start: time, end: time })
      .refine((row) => row.start !== row.end)
      .nullable(),
  })
  .refine((row) => (row.through === null ? row.repeat !== 'daily' : row.through >= row.from));
const mode = z.enum(['together', 'separate']);
const preferences = z.strictObject({
  monthly: monthly.nullable(),
  weeks: z.array(z.int().min(1).max(5)).max(5).refine(distinct),
  times: z.array(time).max(48).refine(distinct),
  limits: z
    .array(z.strictObject({ teamId: id, monthly }))
    .max(100)
    .refine((rows) => distinct(rows.map((row) => row.teamId))),
});

export const substituteRequestSchema = z.strictObject({ id, requestId: id });
const reason = text(500).optional();
const response = z.enum(['accepted', 'declined']);
const opportunity = { ...candidateRequestSchema.shape, offerId: id };

export const scheduleChangeSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('settings'),
    version: z.union([id, z.hash('sha256')]),
    edit: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('block'), block, replaceDate: date.optional() }),
      z.strictObject({ kind: z.literal('delete'), id }),
      z.strictObject({ kind: z.literal('preferences'), preferences }),
      z.strictObject({ kind: z.literal('sharing'), enabled: z.boolean() }),
    ]),
  }),
  z.strictObject({
    type: z.literal('household'),
    edit: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('invite'), mode }),
      z.strictObject({ kind: z.literal('join'), id, mode }),
      z.strictObject({ kind: z.literal('confirm'), id, confirmation: z.hash('sha256') }),
      z.strictObject({ kind: z.literal('remove'), id }),
    ]),
  }),
  z.strictObject({
    type: z.literal('availability'),
    date,
    unavailable: z.boolean(),
  }),
  z
    .strictObject({
      type: z.literal('respond'),
      ...substituteRequestSchema.shape,
      response,
      reason,
    })
    .refine((change) => change.response === 'declined' || change.reason === undefined),
  z.strictObject({ type: z.literal('withdraw'), ...substituteRequestSchema.shape, reason }),
  z.strictObject({ type: z.literal('sheet'), ...candidateRequestSchema.shape, open: z.boolean() }),
  z.strictObject({ type: z.literal('signup'), ...opportunity }),
  z.strictObject({
    type: z.literal('askSubstitute'),
    ...substituteRequestSchema.shape,
    version: version.positive(),
    key: z.hash('sha256'),
  }),
  z.strictObject({
    type: z.literal('cancelSubstitute'),
    ...substituteRequestSchema.shape,
    offerId: id,
  }),
  z.strictObject({ type: z.literal('answerSubstitute'), ...opportunity, response }),
  z.strictObject({
    type: z.literal('position'),
    ...target,
    name: text(100).min(1),
    group,
    ...services,
    calls: calls.optional(),
  }),
  z.strictObject({
    type: z.literal('ministry'),
    ...target,
    teamId: id,
    teamVersion: version.positive(),
    teamPositionId: id.optional(),
    ...services,
    calls: calls.optional(),
  }),
  z.strictObject({ type: z.literal('duties'), ...target, positionId: id, ...services, calls }),
  z.strictObject({ type: z.literal('teamCalls'), ...target, teamId: id, calls }),
  z.strictObject({ type: z.literal('attendance'), ...target, positionId: id, calls }),
  z.strictObject({
    type: z.literal('regroup'),
    ...target,
    positionId: id,
    group,
  }),
  z.strictObject({
    type: z.literal('assign'),
    ...candidateRequestSchema.shape,
    userId: text(255).min(1).nullable(),
    reviewedWarnings: z
      .strictObject({
        overlap: z.boolean(),
        unavailable: z.boolean(),
        preferences: z.array(z.enum(preferenceWarnings)).max(preferenceWarnings.length).optional(),
      })
      .optional(),
  }),
  z.strictObject({
    type: z.enum(['remove', 'request', 'remind', 'retry']),
    ...target,
    positionId: id,
  }),
]) satisfies z.ZodType<ScheduleChange>;

const weeks = z.int().min(1).max(12);
const unique = (values: string[]) => new Set(values).size === values.length;

export const ministrySchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('team'),
    id,
    version,
    name: text(100).min(1),
    serviceTypeIds: z.array(id).max(500).refine(unique),
  }),
  z.strictObject({
    type: z.literal('role'),
    ...target,
    positionId: id.optional(),
    name: text(100).min(1),
    needed: z.int().min(1).max(100),
  }),
  z.strictObject({
    type: z.literal('member'),
    ...target,
    userId: text(255).min(1),
    generation: z.string().length(64),
    active: z.boolean(),
    leader: z.boolean(),
    positionIds: z.array(id).max(100).refine(unique),
  }),
]) satisfies z.ZodType<MinistryChange>;

const selectedPlans = z
  .array(z.strictObject(target))
  .min(1)
  .max(selectionLimit)
  .refine((rows) => unique(rows.map((row) => row.id)));

const presetName = text(80)
  .min(1)
  .regex(/^[^\p{Cc}]+$/u);
export const presetSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('view'),
    name: presetName,
    period: z.strictObject({ from: date, to: date, serviceTypeId: id.optional() }),
    compare: z.boolean(),
    filters: overviewSchema.pick({ series: true, season: true }),
    rows: z.array(z.enum(comparisonRows)).max(comparisonRows.length).refine(unique),
  }),
  z.strictObject({
    type: z.literal('lineup'),
    name: presetName,
    teamId: id,
    serviceTypeId: id,
    seats: z
      .array(
        z.strictObject({ positionId: id, seat: z.int().min(1).max(100), userId: text(255).min(1) }),
      )
      .min(1)
      .max(100)
      .refine((rows) => unique(rows.map((row) => row.userId))),
  }),
  z.strictObject({ type: z.literal('remove'), id }),
]) satisfies z.ZodType<PresetChange>;

export const matrixSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('cell'),
    plans: selectedPlans,
    positionId: id,
    sourceId: id.optional(),
  }),
  z.strictObject({ type: z.literal('lineup'), plans: selectedPlans, lineupId: id }),
]) satisfies z.ZodType<MatrixSelection>;

export const approvalSchema = z.strictObject({
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/u),
  userId: text(255).min(1).optional(),
});

const automaticSelection = {
  plans: selectedPlans,
  teamId: id.optional(),
  choices: z
    .array(z.strictObject({ positionId: id, userId: text(255).min(1).nullable() }))
    .max(2400)
    .refine((rows) => unique(rows.map((row) => row.positionId))),
};
export const automaticSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('review'), ...automaticSelection }),
  z.strictObject({
    type: z.literal('apply'),
    ...automaticSelection,
    fingerprint: z.string().length(64),
  }),
  z.strictObject({
    type: z.literal('undo'),
    runId: id,
    planIds: z.array(id).min(1).max(selectionLimit).refine(unique),
  }),
]) satisfies z.ZodType<AutomaticInput>;

const rotationLink = {
  teamId: id.optional(),
  teamPositionId: id.optional(),
  seat: z.int().min(1).max(100).optional(),
};
export const batchSchema = z
  .discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('repeat'),
      serviceTypeId: id,
      templateId: id.optional(),
      draft: z.strictObject({ plan, basis }).optional(),
      first: date,
      lessons: z
        .record(date, z.strictObject({ theme: text(200), scripture: text(500) }))
        .refine((value) => Object.keys(value).length <= 52)
        .optional(),
      weeks,
      end: z.union([
        z.strictObject({ count: z.int().min(1).max(52) }),
        z.strictObject({ until: date }),
      ]),
      series: text(160),
      season: text(160),
    }),
    z.strictObject({
      type: z.literal('rotate'),
      plans: selectedPlans,
      ...rotationLink,
      serviceTypeId: id,
      name: text(100).min(1),
      group,
      time: time.nullable(),
      // An empty list targets a calls-only position. Omitting it targets every service.
      starts: z
        .array(z.strictObject({ time, dayOffset: slot.shape.dayOffset }))
        .max(maxTimes)
        .optional(),
      from: date,
      to: date,
      every: weeks,
      users: z.array(text(255).min(1)).min(1).max(52).refine(unique),
    }),
  ])
  .refine(
    (value) =>
      value.type === 'repeat' ||
      ((!value.starts || value.time === null) &&
        [0, 3].includes([value.teamId, value.teamPositionId, value.seat].filter(Boolean).length)),
  );

export const copyItemsSchema = z.strictObject({
  source: z.strictObject(target),
  destination: z.strictObject(target),
  items: z.array(id).min(1).max(maxItems).refine(unique),
});

export const recallSchema = z
  .strictObject({
    revisionId: id,
    memberId,
    positionId: id.optional(),
    key: text(20).refine((value) => parseKey(value) === value),
  })
  .refine((value) => Boolean(value.memberId) !== Boolean(value.positionId));

const performance = z
  .strictObject({
    id,
    title: text(300).min(1),
    revisionId: id.optional(),
    key: text(20),
    memberId,
    leader: text(160),
    skipped: z.boolean(),
    added: z.boolean(),
  })
  .refine(
    (value) =>
      !(value.added && value.skipped) && (!value.revisionId || parseKey(value.key) === value.key),
  );

export const completionSchema = z.strictObject({
  serviceId: id,
  token: id.nullable(),
  songs: z
    .array(performance)
    .max(maxItems * 2)
    .refine((rows) => unique(rows.map((row) => row.id))),
  undo: z.boolean().optional(),
});
