import { readMediaObject } from '@sundae/app-planner/queries';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSession } from './Auth';
import { servePlannerMedia } from './PlannerMedia';
import { storage } from './Storage';

vi.mock(import('./Auth'));
vi.mock(import('./DB'));
vi.mock(import('./Storage'));
vi.mock(import('@sundae/app-planner/queries'));
vi.mock(import('@sundae/config'), () => ({
  sundaeConfig: {
    name: 'Sundae',
    i18n: { locales: ['en', 'fr'], defaultLocale: 'en' },
    settings: { allowSignup: true, apps: ['planner'] },
  },
}));

const owners = [
  { type: 'org', id: 'one' },
  { type: 'church', id: 'north' },
];
const parts = { owners, name: 'file', resource: 'planner-media' };
const file = {
  id: 'file',
  filename: 'Report.pdf',
  revision: 1,
  contentType: 'application/pdf',
  size: 10,
  url: '/api/storage/org/one/church/north/planner-media/file',
};

function request(range?: string) {
  return new Request(new URL(file.url, 'https://example.org'), {
    headers: range ? { Range: range } : {},
  });
}

describe(servePlannerMedia, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSession, { partial: true, deep: true }).mockResolvedValue({
      user: { id: 'reader' },
    });
    vi.mocked(readMediaObject).mockResolvedValue(file);
    vi.mocked(storage.get).mockImplementation(async (_key, range) => {
      const bytes = new Uint8Array(await new Blob(['0123456789']).arrayBuffer());
      const body = range ? bytes.slice(range.start, range.end + 1) : bytes;
      return { size: body.length, body: new Blob([body]).stream() };
    });
  });

  it('serves an inline PDF without caching', async () => {
    const response = await servePlannerMedia(request(), parts);

    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('content-disposition')).toContain('inline');
    await expect(response.text()).resolves.toBe('0123456789');
  });

  it('denies a second request after revocation, including requests for a range', async () => {
    await servePlannerMedia(request(), parts);
    vi.mocked(readMediaObject).mockResolvedValue(null);
    const denied = await servePlannerMedia(request('bytes=0-1'), parts);

    expect(denied.status).toBe(404);
    expect(denied.headers.get('cache-control')).toContain('no-store');
    expect(denied.headers.has('content-range')).toBeFalsy();
    expect(storage.get).toHaveBeenCalledOnce();
  });

  it.each([
    ['bytes=7-', '789'],
    ['bytes=-3', '789'],
    ['bytes=7-99', '789'],
  ])('streams a bounded read for %s', async (value, expected) => {
    const response = await servePlannerMedia(request(value), parts);

    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 7-9/10');
    expect(response.headers.get('content-length')).toBe('3');
    await expect(response.text()).resolves.toBe(expected);
  });

  it.each(['bytes=1-0', 'bytes=-0', 'bytes=10-', 'bytes=2-3,6-7', 'bytes=bad'])(
    'refuses unsatisfiable range %s',
    async (value) => {
      const response = await servePlannerMedia(request(value), parts);

      expect(response.status).toBe(416);
      expect(response.headers.get('content-range')).toBe('bytes */10');
      expect(storage.get).not.toHaveBeenCalled();
    },
  );

  it('sends unsupported formats as downloads and hides missing objects', async () => {
    vi.mocked(readMediaObject).mockResolvedValue({
      ...file,
      filename: 'Stage (2).pptx',
      contentType: 'application/octet-stream',
    });
    const response = await servePlannerMedia(request(), parts);

    expect(response.headers.get('content-disposition')).toBe(
      "attachment; filename*=UTF-8''Stage%20%282%29.pptx",
    );

    vi.mocked(storage.get).mockReset();
    const missing = await servePlannerMedia(request(), parts);

    expect(missing.status).toBe(404);
  });

  it('returns the same length and disposition on HEAD without a response body', async () => {
    const response = await servePlannerMedia(new Request(request(), { method: 'HEAD' }), parts);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe('10');
    expect(response.headers.get('content-disposition')).toContain('inline');
    expect(response.body).toBeNull();
  });

  it('rejects incomplete ownership chains before resolving access', async () => {
    const response = await servePlannerMedia(request(), { ...parts, owners: owners.slice(0, 1) });

    expect(response.status).toBe(404);
    expect(readMediaObject).not.toHaveBeenCalled();
  });
});
