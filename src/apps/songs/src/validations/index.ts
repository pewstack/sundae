import * as z from 'zod';
import { colors, maxNoteLength, maxStrokePoints } from '../Annotations';
import type { AnnotationEdit } from '../Annotations';
import { attachmentFormat, referenceUrl } from '../Attachments';
import { chartSections, keys } from '../Chart';
import type { AttachmentChange, ChartTarget, SessionRequest, SongsChange } from '../contracts';
import {
  maxCcliLength,
  maxChartLength,
  maxUsageCount,
  maxCollectionEntries,
  maxCreditsLength,
  maxDetailLength,
  maxMeterLength,
  maxPdfPages,
  maxSequenceLength,
  maxTempo,
  minTempo,
} from '../Limits';

// PostgreSQL text and JSONB reject NUL and unpaired surrogates. Never "repair" a chart.
const text = (length: number) =>
  z
    .string()
    .max(length)
    .refine((value) => !value.includes('\0') && value.isWellFormed());

const detail = text(maxDetailLength).trim();
const title = detail.min(1);
const version = z.int32().nonnegative();
const id = z.uuid();
const key = z.enum(keys);

const attachment = {
  revisionId: id,
  name: title.refine((value) => !/\p{Cc}/u.test(value)),
  key: z.union([key, z.literal('')]),
};

export const attachmentChangeSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...attachment,
    type: z.literal('file'),
    file: z.file().refine(attachmentFormat),
  }),
  z.strictObject({
    ...attachment,
    type: z.literal('link'),
    url: z.string().transform(referenceUrl).pipe(z.string()),
  }),
  z.strictObject({ type: z.literal('remove'), revisionId: id, id }),
]) satisfies z.ZodType<AttachmentChange>;

export const chartTargetSchema = z.strictObject({
  revisionId: id,
  pin: z.strictObject({ collectionId: id, entryId: id }).optional(),
}) satisfies z.ZodType<ChartTarget>;

export const pendingRevisionsSchema = z.array(id).max(maxCollectionEntries);

const coordinate = z.int().min(0).max(10_000);
const point = z.tuple([coordinate, coordinate]);
const color = z.enum(colors);
const pageMark = { attachmentId: id, page: z.int().positive().max(maxPdfPages), color };

export const annotationEditSchema = z
  .strictObject({
    chart: chartTargetSchema,
    id,
    previous: id.nullable(),
    token: id,
    mark: z
      .discriminatedUnion('kind', [
        z.strictObject({
          kind: z.literal('note'),
          color,
          section: version.nullable(),
          text: text(maxNoteLength).trim().min(1),
        }),
        z.strictObject({
          ...pageMark,
          kind: z.literal('text'),
          point,
          text: text(maxNoteLength).trim().min(1),
        }),
        z.strictObject({
          ...pageMark,
          kind: z.enum(['pen', 'highlight']),
          points: z.array(point).min(2).max(maxStrokePoints),
        }),
      ])
      .nullable(),
  })
  .refine(
    (edit) => edit.previous !== edit.token && (edit.previous !== null || edit.mark !== null),
  ) satisfies z.ZodType<AnnotationEdit>;

const ccli = text(maxCcliLength).trim().regex(/^\d*$/u);
const tempo = z.int().min(minTempo).max(maxTempo);

export const songEditSchema = z.object({
  id,
  songId: id,
  version,
  title,
  writer: detail,
  artist: detail,
  language: detail,
  credits: text(maxCreditsLength).trim(),
  source: detail,
  chart: text(maxChartLength).refine((chart) =>
    chartSections(chart).some((section) => section.lines.length),
  ),
  arrangement: detail.min(1),
  key,
  tempo,
  ccli: ccli.optional(),
  meter: text(maxMeterLength).trim(),
});

const collection = z.object({
  id,
  title,
  isPublic: z.boolean().default(false),
  version,
  entries: z
    .array(
      z.object({
        id,
        revisionId: id,
        key,
        sequence: z.array(z.int32().nonnegative()).min(1).max(maxSequenceLength).optional(),
      }),
    )
    .max(maxCollectionEntries)
    .refine((items) => new Set(items.map((entry) => entry.id)).size === items.length),
});

const page = z.int32().nonnegative();
const search = text(maxChartLength);
const date = z.iso.date().refine((value) => !value.startsWith('0000'));
const dates = { from: date.optional(), to: date.optional() };
const validDates = (range: { from?: string; to?: string }) =>
  !range.from || !range.to || range.from <= range.to;

export const usageQuerySchema = z
  .strictObject({
    ...dates,
    songId: id.optional(),
    arrangementId: id.optional(),
  })
  .refine(validDates);

const count = z.int().min(0).max(maxUsageCount);
const usage = z.strictObject({
  id,
  version,
  revisionId: id,
  // Accept today in every time zone, including UTC+14.
  date: date.refine(
    (value) => value <= new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10),
  ),
  key,
  printed: count,
  projected: count,
  recorded: count,
  translated: count,
  source: detail,
  credits: text(maxCreditsLength).trim(),
  ccli,
});

const criteria = z
  .strictObject({
    ...dates,
    tags: detail.optional(),
    language: detail.optional(),
    artist: detail.optional(),
    meter: text(maxMeterLength).trim().optional(),
    minTempo: tempo.optional(),
    maxTempo: tempo.optional(),
    never: z.boolean().optional(),
  })
  .refine(validDates)
  .refine(
    (item) =>
      !(item.never && (item.from ?? item.to)) &&
      (!item.minTempo || !item.maxTempo || item.minTempo <= item.maxTempo),
  );

const filters = z.object({
  tab: z.enum(['all_songs', 'favorites', 'recent']),
  key: key.optional(),
  descending: z.boolean(),
  page,
  criteria: criteria.optional(),
});

const preferenceEdit = z.discriminatedUnion('setting', [
  z.object({
    setting: z.literal('search'),
    value: z.object({ name: title, search: detail, filters, archived: z.boolean() }),
  }),
  z.object({ setting: z.literal('removeSearch'), name: title }),
  z.object({ setting: z.enum(['chords', 'large']), value: z.boolean() }),
  z.object({ setting: z.literal('capo'), id, value: z.int().min(0).max(11) }),
  z.object({ setting: z.literal('favorite'), songId: id, value: z.boolean() }),
]);

export const songsChangeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('usage'), entry: usage }),
  z.object({ type: z.literal('removeUsage'), id, version: version.positive() }),
  z.object({ type: z.literal('publish'), song: songEditSchema }),
  z.object({
    type: z.literal('archive'),
    songId: id,
    version: version.positive(),
    archived: z.boolean(),
  }),
  z.object({ type: z.literal('collection'), collection }),
  z.object({
    type: z.literal('appendEntry'),
    collectionId: id,
    version: version.positive(),
    revisionId: id,
  }),
  z.object({ type: z.literal('claimCollection'), collectionId: id, version: version.positive() }),
  z.object({ type: z.literal('preferences'), edit: preferenceEdit }),
]) satisfies z.ZodType<SongsChange>;

export const songsQuerySchema = z.discriminatedUnion('section', [
  z.object({ section: z.literal('collections'), collection: detail.optional() }),
  z.object({
    section: z.literal('library'),
    filters,
    song: detail.optional(),
    previewId: detail.optional(),
    search: search.optional(),
    archived: z.boolean().optional(),
  }),
]);

export const songLookupSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('usage'), query: usageQuerySchema, page }),
  z.object({ type: z.literal('picker'), search, page }),
  z.object({ type: z.literal('versions'), songId: id, arrangementId: id.optional() }),
  z.object({ type: z.literal('revision'), revisionId: id }),
  z.object({ type: z.literal('titles') }),
]);

const session = { collectionId: id, version: version.positive() };
const position = z.strictObject({ id, occurrence: version.optional() });
export const sessionRequestSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...session, type: z.literal('start'), position }),
  z.strictObject({ ...session, type: z.literal('read'), sessionId: id.optional() }),
  z.strictObject({
    ...session,
    type: z.literal('cue'),
    sessionId: id,
    serial: version.positive(),
    position,
  }),
  z.strictObject({ ...session, type: z.literal('end'), sessionId: id }),
]) satisfies z.ZodType<SessionRequest>;
