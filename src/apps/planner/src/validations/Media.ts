import * as z from 'zod';
import type { MediaChange } from '../contracts';
import { mediaLimit } from '../contracts/Media';

const text = z
  .string()
  .max(180)
  .refine((value) => value.isWellFormed() && !/[\p{Cc}\p{Cf}]/u.test(value))
  .trim();
const id = z.uuid();
export const mediaSearch = z.strictObject({ query: text, page: z.int().min(0).max(1_000_000) });
export const mediaUpload = z.strictObject({
  filename: text.min(1).refine((value) => !/[/\\:]/u.test(value) && !value.startsWith('.')),
  size: z.int().positive().max(mediaLimit),
  assetId: id.optional(),
});

export const mediaChange = z.union([
  z.strictObject({ type: z.literal('rename'), assetId: id, title: text.min(1) }),
  z.strictObject({ type: z.literal('delete'), fileId: id }),
  z.strictObject({
    type: z.enum(['attach', 'detach']),
    fileId: id,
    replace: id.optional(),
    positionId: id.optional(),
    teamId: id.optional(),
    target: z.strictObject({
      type: z.enum(['plan', 'service']),
      version: z.int32().positive(),
      id,
      itemId: id.optional(),
    }),
  }),
]) satisfies z.ZodType<MediaChange>;

// Only passive, recognized formats are eligible for inline delivery. Production
// formats without a native viewer always download, regardless of browser MIME.
const downloads = new Set([
  'doc',
  'docx',
  'odt',
  'rtf',
  'xls',
  'xlsx',
  'ods',
  'csv',
  'txt',
  'md',
  'ppt',
  'pptx',
  'pps',
  'ppsx',
  'odp',
  'key',
  'pages',
  'numbers',
  'pro',
  'pro6',
  'pro7',
  'protheme',
  'proplaylist',
  'propresenter',
  'zip',
  'aif',
  'aiff',
  'mid',
  'midi',
  'avi',
  'mkv',
  'wmv',
  'heic',
  'tif',
  'tiff',
  'psd',
]);
const previews = new Map<string, [string, (header: string) => boolean]>([
  ['pdf', ['application/pdf', (h) => h.startsWith('%PDF-')]],
  ['png', ['image/png', (h) => h.startsWith('\u0089PNG\r\n\u001A\n')]],
  ['jpg', ['image/jpeg', (h) => h.startsWith('\u00FF\u00D8\u00FF')]],
  ['webp', ['image/webp', (h) => h.startsWith('RIFF') && h.startsWith('WEBP', 8)]],
  ['gif', ['image/gif', (h) => /^GIF8[79]a/u.test(h)]],
  ['wav', ['audio/wav', (h) => h.startsWith('RIFF') && h.startsWith('WAVE', 8)]],
  ['mp3', ['audio/mpeg', (h) => h.startsWith('ID3') || /^\u00FF[\u00E0-\u00FF]/u.test(h)]],
  ['aac', ['audio/aac', (h) => /^\u00FF[\u00F0-\u00FF]/u.test(h)]],
  ['ogg', ['audio/ogg', (h) => h.startsWith('OggS')]],
  ['flac', ['audio/flac', (h) => h.startsWith('fLaC')]],
  ['m4a', ['audio/mp4', (h) => h.startsWith('ftyp', 4)]],
  ['mp4', ['video/mp4', (h) => h.startsWith('ftyp', 4)]],
  ['mov', ['video/quicktime', (h) => ['ftyp', 'moov', 'mdat', 'wide'].includes(h.slice(4, 8))]],
  ['webm', ['video/webm', (h) => h.startsWith('\u001A\u0045\u00DF\u00A3')]],
  ['ogv', ['video/ogg', (h) => h.startsWith('OggS')]],
]);

export function mediaFormat(filename: string) {
  const extension = /\.([a-z0-9]+)$/iu.exec(filename)?.[1]?.toLowerCase();
  if (!extension) {
    return null;
  }
  if (downloads.has(extension)) {
    return { contentType: 'application/octet-stream', matches: () => true };
  }
  const aliases = new Map([
    ['jpeg', 'jpg'],
    ['m4v', 'mp4'],
    ['oga', 'ogg'],
    ['opus', 'ogg'],
  ]);
  const format = previews.get(aliases.get(extension) ?? extension);
  return format && { contentType: format[0], matches: format[1] };
}
