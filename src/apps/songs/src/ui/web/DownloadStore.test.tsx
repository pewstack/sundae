import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnnotationEdit } from '../../Annotations';
import type { CollectionDownloads, DownloadHost, SongsActions } from '../../contracts';
import { finishedEdit, newEdit } from '../../Editing';
import { defaultPreferences } from '../../Preferences';
import { createCollection } from '../../Rehearsal';
import {
  clearDownloads,
  queueAnnotation,
  removeDownload,
  savedCollections,
  saveDownload,
  watchDownloads,
} from './DownloadStore';

async function setup() {
  const song = {
    ...finishedEdit(newEdit({ defaultName: 'Acoustic' })),
    revisionId: 'old',
    revision: 1,
    publishedAt: '2026-01-01',
    publishedBy: 'Sam',
    archived: false,
  };
  const entry = { id: 'first', revisionId: song.revisionId, key: song.key };
  const collection = { ...createCollection({ title: 'Friday' }), entries: [entry] };
  const scope = { userId: 'sam', churchId: 'north', organizationId: 'org' };
  const preferences = { ...defaultPreferences, capos: { first: 0 } };
  const edit: AnnotationEdit = {
    chart: { revisionId: 'old', pin: { collectionId: collection.id, entryId: entry.id } },
    id: 'note',
    token: 'first',
    previous: null,
    mark: { kind: 'note', section: null, color: 'blue', text: 'Count in' },
  };
  const manifest = {
    version: collection.version,
    preferences,
    revisions: ['old'],
    attachments: [],
    annotationTargets: [{ chart: edit.chart, pdfs: [] }],
  };
  const check = vi.fn<DownloadHost['check']>().mockResolvedValue(manifest);
  const saveAnnotation = vi.fn<DownloadHost['saveAnnotation']>().mockResolvedValue('ok');
  const host: CollectionDownloads = {
    scope,
    check,
    saveAnnotation,
    account: () => scope.userId,
    prepare: async () => {
      await Promise.resolve();
    },
    file: vi.fn<CollectionDownloads['file']>(),
  };
  const read = vi.fn<SongsActions['read']>().mockResolvedValue({
    status: 'ok',
    canEdit: false,
    snapshot: {
      charts: [song],
      collections: [collection],
      preferences,
      pinnedIds: [],
      arrangements: [],
    },
  });
  await saveDownload({ host, id: collection.id, read });
  async function current() {
    const [download] = await savedCollections(host);
    if (!download) {
      throw new Error('Missing download');
    }
    return download;
  }
  async function hasLock(state: 'pending' | 'held') {
    const locks = await navigator.locks.query();
    return locks[state]?.some((lock) => lock.name?.includes(collection.id));
  }
  return { host, check, saveAnnotation, edit, current, manifest, hasLock };
}

async function queuedEdits() {
  const fixture = await setup();
  const { host, current, edit } = fixture;
  const second: AnnotationEdit = {
    ...edit,
    previous: edit.token,
    token: 'second',
    mark: { kind: 'note', section: null, color: 'blue', text: 'Count four' },
  };
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  await expect(queueAnnotation(host, await current(), edit)).resolves.toBe('ok');
  await expect(queueAnnotation(host, await current(), second)).resolves.toBe('ok');
  online.mockRestore();
  return { ...fixture, second };
}

function syncOnce(host: DownloadHost) {
  const stop = watchDownloads(host);
  stop();
}

describe(queueAnnotation, () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await clearDownloads();
  });

  it('waits for the active sync on focus and reads the committed queue', async () => {
    const { host, current, saveAnnotation, check, edit, second, manifest, hasLock } =
      await queuedEdits();
    const response = Promise.withResolvers<'ok'>();
    saveAnnotation
      .mockResolvedValueOnce('ok')
      .mockReturnValueOnce(response.promise)
      .mockResolvedValue('conflict');
    const stop = watchDownloads(host);
    try {
      await expect.poll(() => saveAnnotation.mock.calls.length).toBe(2);
      check.mockResolvedValue({ ...manifest, annotationTokens: [second.token] });
      window.dispatchEvent(new Event('focus'));
      await expect.poll(async () => await hasLock('pending')).toBeTruthy();
      await expect(current()).resolves.toMatchObject({ pending: [second] });
    } finally {
      stop();
      response.resolve('ok');
    }
    await expect.poll(() => check.mock.lastCall?.[0].pendingRevisions).toStrictEqual([]);
    const saved = await current();
    expect(saved.pending).toStrictEqual([]);
    expect(saved.conflict).toBeFalsy();
    expect(saveAnnotation.mock.calls).toStrictEqual([
      [host.scope, edit],
      [host.scope, second],
    ]);
  });

  it('resumes at the unacknowledged edit after an interrupted replay', async () => {
    const { host, current, edit, second, saveAnnotation } = await queuedEdits();
    saveAnnotation.mockResolvedValueOnce('ok').mockImplementationOnce(() => {
      throw new Error('Interrupted');
    });
    syncOnce(host);
    await expect.poll(() => saveAnnotation.mock.calls.length).toBe(2);
    await expect(current()).resolves.toMatchObject({ pending: [second] });
    syncOnce(host);
    await expect.poll(current).toMatchObject({ pending: [] });
    expect(saveAnnotation.mock.calls).toStrictEqual([
      [host.scope, edit],
      [host.scope, second],
      [host.scope, second],
    ]);
  });

  it('preserves an edit enqueued while the previous save is in flight', async () => {
    const { host, current, edit, second, saveAnnotation } = await queuedEdits();
    const response = Promise.withResolvers<'ok'>();
    saveAnnotation.mockResolvedValueOnce('ok').mockReturnValueOnce(response.promise);
    syncOnce(host);
    const third = { ...second, token: 'third', previous: second.token };
    try {
      await expect.poll(() => saveAnnotation.mock.calls.length).toBe(2);
      await expect(queueAnnotation(host, await current(), third)).resolves.toBe('ok');
    } finally {
      response.resolve('ok');
    }
    await expect
      .poll(current)
      .toMatchObject({ pending: [], annotations: [{ token: third.token }] });
    expect(saveAnnotation.mock.calls).toStrictEqual([
      [host.scope, edit],
      [host.scope, second],
      [host.scope, third],
    ]);
  });

  it('stops replay when a download is removed during a save', async () => {
    const { host, current, saveAnnotation, hasLock } = await queuedEdits();
    const response = Promise.withResolvers<'ok'>();
    saveAnnotation.mockReturnValueOnce(response.promise);
    syncOnce(host);
    try {
      await expect.poll(() => saveAnnotation.mock.calls.length).toBe(1);
      await removeDownload(await current());
    } finally {
      response.resolve('ok');
    }
    await expect.poll(async () => await hasLock('held')).toBeFalsy();
    await expect(savedCollections(host)).resolves.toStrictEqual([]);
    expect(saveAnnotation).toHaveBeenCalledOnce();
  });

  it('retries the original revision after a version change and an interrupted save', async () => {
    const { host, current, edit, saveAnnotation, check, manifest } = await setup();
    const download = await current();
    const { scope, collection } = download;
    check.mockResolvedValue({
      ...manifest,
      version: collection.version + 1,
      revisions: ['new'],
      annotationTargets: [{ chart: { revisionId: 'old' }, pdfs: [] }],
    });
    saveAnnotation.mockRejectedValueOnce(new Error('Offline'));
    await expect(queueAnnotation(host, download, edit)).resolves.toBe('ok');
    const original = { ...edit, chart: { revisionId: 'old' } };
    await expect.poll(current).toMatchObject({
      stale: true,
      charts: [],
      pending: [original],
      annotations: [{ revisionId: 'old', mark: edit.mark }],
    });
    expect(check).toHaveBeenLastCalledWith({
      scope,
      collection: collection.id,
      pendingRevisions: ['old'],
    });
    syncOnce(host);
    await expect.poll(current).toMatchObject({
      stale: true,
      charts: [],
      pending: [],
      annotations: [],
    });
    expect(saveAnnotation.mock.calls).toStrictEqual([
      [scope, original],
      [scope, original],
    ]);
  });
});
