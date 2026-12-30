import type { UsageEntry } from './contracts';

export const categories = ['printed', 'projected', 'recorded', 'translated'] as const;

// Quoting alone does not stop spreadsheets from interpreting a credit as a formula.
function cell(value: string | number) {
  const text = String(value);
  const safe = /^\s*[=+@-]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function usageCsv(entries: UsageEntry[]) {
  const columns = [
    'date',
    'title',
    'arrangement',
    'revision',
    'key',
    'writer',
    'artist',
    'ccli',
    'credits',
    'source',
    ...categories,
    'songId',
    'arrangementId',
    'revisionId',
    'id',
  ] as const;
  const rows = entries.map((entry) => columns.map((field) => cell(entry[field])).join(','));
  return `\uFEFF${[columns.join(','), ...rows].join('\r\n')}\r\n`;
}
