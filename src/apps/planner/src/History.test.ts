import { describe, expect, it } from 'vitest';
import { initialHistory } from './History';
import { safeResource } from './Order';
import { historyQuerySchema } from './validations';

describe('Music history queries', () => {
  const songId = crypto.randomUUID();

  it.each([
    { ...initialHistory, page: -1 },
    { ...initialHistory, filter: 'other' },
    { ...initialHistory, search: 'a'.repeat(301) },
    { ...initialHistory, songId },
    { songId: 'other' },
    { songId, arrangementId: 'other' },
    { songId, pastPage: 1.5 },
    { songId, upcomingPage: 1_000_001 },
    { songId, arrangementPage: -1 },
    { songId, limit: 500 },
    { details: [] },
    { details: [{ songId }, { songId }] },
    { details: Array.from({ length: 21 }, () => ({ songId: crypto.randomUUID() })) },
  ])('rejects invalid music history request %#', (input) => {
    expect(historyQuerySchema.safeParse(input).success).toBeFalsy();
  });
});

describe(safeResource, () => {
  it('accepts a secure external link with a query and fragment', () => {
    expect(safeResource('https://media.example.org/track?part=horn#solo')).toBeTruthy();
  });

  it.each([
    '//example.org/file',
    // oxlint-disable-next-line no-script-url -- Exercise rejection of executable links.
    'javascript:alert(1)',
    'data:text/html,test',
    'https://member:secret@example.org',
    'http://example.org',
    'https://example.org\n/path',
    'https://localhost/a',
    'https://127.0.0.1/a',
    'https://localhost./private',
    'https://@example.org/path',
    'https://example.org\\@other.org',
  ])('rejects unsafe resource %#', (value) => {
    expect(safeResource(value)).toBeFalsy();
  });
});
