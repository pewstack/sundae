import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnnotationEdit } from '../../Annotations';
import type { CollectionDownloads, DownloadHost, SongsActions } from '../../contracts';
import { finishedEdit, newEdit } from '../../Editing';
import { defaultPreferences } from '../../Preferences';
import { createCollection } from '../../Rehearsal';
import {
  clearDownloads,
  queueAnnotation,
  savedCollections,
  saveDownload,
  watchDownloads,
} from './DownloadStore';

describe(queueAnnotation, () => {
  afterEach(clearDownloads);

  it('retries the original revision after a version change and an interrupted save', async () => {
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
    const check = vi
      .fn<DownloadHost['check']>()
      .mockResolvedValueOnce({
        version: collection.version,
        preferences,
        revisions: ['old'],
        attachments: [],
      })
      .mockResolvedValue({
        version: collection.version + 1,
        preferences,
        revisions: ['new'],
        attachments: [],
        annotationTargets: [{ chart: { revisionId: 'old' }, pdfs: [] }],
      });
    const saveAnnotation = vi
      .fn<DownloadHost['saveAnnotation']>()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValue('ok');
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
    const [download] = await savedCollections(host);
    if (!download) {
      throw new Error('Missing download');
    }
    const edit: AnnotationEdit = {
      chart: { revisionId: 'old', pin: { collectionId: collection.id, entryId: entry.id } },
      id: 'note',
      token: 'first',
      previous: null,
      mark: { kind: 'note', section: null, color: 'blue', text: 'Count in' },
    };
    await expect(queueAnnotation(host, download, edit)).resolves.toBe('ok');
    const original = { ...edit, chart: { revisionId: 'old' } };
    await expect
      .poll(async () => await savedCollections(host))
      .toMatchObject([
        {
          stale: true,
          charts: [],
          pending: [original],
          annotations: [{ revisionId: 'old', mark: edit.mark }],
        },
      ]);
    expect(check).toHaveBeenLastCalledWith({
      scope,
      collection: collection.id,
      pendingRevisions: ['old'],
    });
    const stop = watchDownloads(host);
    stop();
    await expect
      .poll(async () => await savedCollections(host))
      .toMatchObject([
        {
          stale: true,
          charts: [],
          pending: [],
          annotations: [],
        },
      ]);
    expect(saveAnnotation.mock.calls).toStrictEqual([
      [scope, original],
      [scope, original],
    ]);
  });
});
