import { describe, expect, it } from 'vitest';
import type { Annotation } from './Annotations';
import type { Collection, Song, SongAttachment } from './contracts';
import {
  belongsTo,
  changed,
  collectFiles,
  downloadContent,
  missingItems,
  reconcile,
  withSavedFiles,
} from './Downloads';
import type { Download } from './Downloads';
import { finishedEdit, newEdit } from './Editing';
import { createCollection } from './Rehearsal';

const part = {
  id: 'pdf',
  revisionId: 'old',
  name: 'Score',
  key: 'G',
  source: { kind: 'pdf', size: 5, contentType: 'application/pdf', objectKey: 'score' },
} satisfies SongAttachment;
const link: SongAttachment = {
  ...part,
  id: 'link',
  name: 'Video',
  source: { kind: 'link', url: 'https://example.org/' },
};
const recording: SongAttachment = {
  ...part,
  id: 'mp3',
  name: 'Guide',
  source: { kind: 'audio', size: 3, contentType: 'audio/mpeg', objectKey: 'guide' },
};
const song: Song = {
  ...finishedEdit(newEdit({ defaultName: 'Acoustic' })),
  title: 'Daybreak',
  chart: '[G]Rise',
  archived: true,
  revisionId: 'old',
  revision: 1,
  publishedAt: '2026-01-01T12:00:00Z',
  publishedBy: 'Sam',
  attachments: [part, recording, link],
};
const collection: Collection = {
  ...createCollection({ title: 'Friday' }),
  entries: [
    { id: 'first', revisionId: 'old', key: 'A' },
    { id: 'repeat', revisionId: 'old', key: 'G' },
  ],
};
const pdf = new Blob(['%PDF-'], { type: 'application/pdf' });
const preferences = { large: true, chords: false, capos: { first: 2, repeat: 0 } };
const download: Download = {
  path: '/north/songs/collections',
  savedAt: 1,
  collection,
  preferences,
  charts: [song],
  scope: { userId: 'sam', churchId: 'north', organizationId: 'org' },
  files: new Map([[part.id, pdf]]),
  stale: false,
};
const manifest = {
  preferences,
  version: collection.version,
  revisions: ['old'],
  attachments: ['link', 'mp3', 'pdf'],
};

describe(downloadContent, () => {
  it('keeps only the selected rehearsal, pinned revisions and relevant settings', () => {
    const snapshot = {
      charts: [song, { ...song, revisionId: 'latest' }],
      collections: [createCollection({ title: 'Private' }), collection],
      preferences: { ...preferences, capos: { first: 2, other: 5 }, favorites: ['secret'] },
      pinnedIds: [],
      arrangements: [],
    };

    expect(downloadContent(snapshot, collection.id)).toStrictEqual({
      charts: [song],
      collection,
      preferences,
    });
    expect(downloadContent(snapshot, 'missing')).toBeNull();
  });

  it('matches the complete account and church scope', () => {
    expect(belongsTo(download, download.scope)).toBeTruthy();

    for (const field of Object.keys(download.scope)) {
      expect(belongsTo(download, { ...download.scope, [field]: 'other' })).toBeFalsy();
    }
  });
});

describe(collectFiles, () => {
  it('fetches each upload once with an exact pin and excludes external links', async () => {
    const requests: string[] = [];
    const files = await collectFiles({
      ...download,
      read: async (item, entry) => {
        requests.push(`${entry}/${item.id}`);
        return await Promise.resolve(
          item.id === part.id ? pdf : new Blob(['MP3'], { type: 'audio/mpeg' }),
        );
      },
    });

    expect(requests).toStrictEqual(['first/pdf', 'first/mp3']);
    expect([...files.keys()]).toStrictEqual(['pdf', 'mp3']);
    expect(missingItems({ ...download, files })).toStrictEqual({
      entries: [],
      files: [],
      links: [link],
    });
  });

  it('reports absent pins, failed requests and damaged files', async () => {
    const files = await collectFiles({
      ...download,
      read: async (item) => {
        if (item.id === 'mp3') {
          throw new Error('Offline');
        }
        return await Promise.resolve(pdf.slice(0, 2, pdf.type));
      },
    });

    expect(missingItems({ ...download, files }).files).toStrictEqual([part, recording]);
    expect(missingItems({ ...download, charts: [] }).entries).toStrictEqual([1, 2]);
  });
});

describe(withSavedFiles, () => {
  const refresh = { ...download, files: new Map<string, Blob>() };

  it('fills only missing files with verified copies of the same upload', () => {
    expect(withSavedFiles(refresh, download).files.get(part.id)).toBe(pdf);

    const fresh = new Blob(['%PDF-'], { type: pdf.type });
    const next = { ...refresh, files: new Map([[part.id, fresh]]) };

    expect(withSavedFiles(next, download).files.get(part.id)).toBe(fresh);

    for (const blob of [pdf.slice(0, 2, pdf.type), pdf.slice(0, pdf.size, 'audio/mpeg')]) {
      const damaged = { ...download, files: new Map([[part.id, blob]]) };

      expect(withSavedFiles(refresh, damaged).files.size).toBe(0);
    }
  });

  it('rejects changed revisions, object keys and file metadata', () => {
    const mismatches: SongAttachment[] = [
      { ...part, revisionId: 'other' },
      { ...part, source: { ...part.source, objectKey: 'replacement' } },
      { ...part, source: { ...part.source, kind: 'audio' } },
      { ...part, source: { ...part.source, size: 10 } },
      { ...part, source: { ...part.source, contentType: 'audio/mpeg' } },
      { ...part, source: link.source },
    ];
    for (const item of mismatches) {
      const charts = [{ ...song, attachments: [item] }];

      expect(withSavedFiles(refresh, { ...download, charts }).files.size).toBe(0);
      expect(withSavedFiles({ ...refresh, charts }, download).files.size).toBe(0);
    }
  });

  it('excludes files from other churches and collections', () => {
    const scope = { ...download.scope, churchId: 'south' };

    expect(withSavedFiles(refresh, { ...download, scope }).files.size).toBe(0);

    const other = { ...collection, id: 'other' };

    expect(withSavedFiles(refresh, { ...download, collection: other }).files.size).toBe(0);
  });
});

describe(reconcile, () => {
  const item: Annotation = {
    revisionId: song.revisionId,
    id: 'one',
    token: 'first',
    mark: {
      kind: 'text',
      page: 2,
      color: 'red',
      attachmentId: part.id,
      point: [50, 50],
      text: 'Solo',
    },
  };
  const annotated = { ...download, annotations: [item] };
  const chart = {
    revisionId: item.revisionId,
    pin: { collectionId: collection.id, entryId: 'first' },
  };
  const pending = [{ ...item, chart, previous: null }];

  it('flags new settings and versions without adopting them', () => {
    expect(changed(download, manifest)).toBeFalsy();
    expect(changed(download, { ...manifest, version: 3 })).toBeTruthy();

    const next = reconcile(download, {
      ...manifest,
      preferences: { ...preferences, large: false },
    });

    expect(next).toMatchObject({ stale: true, collection, preferences });
  });

  it('flags remote edits and removes private marks and queued changes with withdrawn pages', () => {
    expect(changed(annotated, { ...manifest, annotationTokens: ['first'] })).toBeFalsy();
    expect(changed(annotated, { ...manifest, annotationTokens: ['second'] })).toBeTruthy();

    const next = reconcile(
      { ...annotated, pending },
      {
        ...manifest,
        attachments: ['link'],
        annotationTargets: [{ chart, pdfs: [] }],
      },
    );

    expect(next.annotations).toStrictEqual([]);
    expect(next.pending).toStrictEqual([]);
  });

  it('rechecks surviving edits without inheriting a legacy collection conflict', () => {
    const saved = reconcile(
      { ...annotated, conflict: true, pending },
      { ...manifest, annotationTargets: [{ chart, pdfs: [part.id] }] },
    );

    expect(saved).not.toHaveProperty('conflict');
    expect(saved.pending).toStrictEqual(pending);
  });

  it('drops the conflict with a withdrawn PDF and keeps other edits on the same chart', () => {
    const note = { chart, id: 'two', token: 'third', previous: 'second', mark: null };
    const saved = reconcile(
      { ...annotated, pending: [{ ...item, chart, previous: null, conflict: true }, note] },
      { ...manifest, attachments: [], annotationTargets: [{ chart, pdfs: [] }] },
    );

    expect(saved.annotations).toStrictEqual([]);
    expect(saved.pending).toStrictEqual([note]);
  });

  it('keeps unsynced PDF marks until access to their original revision ends', () => {
    const original = { revisionId: song.revisionId };
    const moved = { ...manifest, version: 3, revisions: ['new'], attachments: [] };
    const saved = reconcile(
      { ...annotated, pending },
      {
        ...moved,
        annotationTargets: [{ chart: original, pdfs: [part.id] }],
      },
    );

    expect(saved.pending).toStrictEqual([{ ...item, previous: null, chart: original }]);
    expect(saved).toMatchObject({ annotations: [item], charts: [], files: new Map() });

    const revoked = reconcile(saved, { ...moved, annotationTargets: [] });

    expect(revoked).toMatchObject({ pending: [], annotations: [] });
  });

  it('uses a replacement entry only for the same revision', () => {
    const edit = { id: 'one', chart, token: 'second', previous: 'first', mark: null };
    const replacement = { ...chart, pin: { ...chart.pin, entryId: 'replacement' } };
    const next = reconcile(
      { ...download, pending: [edit] },
      {
        ...manifest,
        version: 3,
        annotationTargets: [{ chart: replacement, pdfs: [] }],
      },
    );

    expect(next.pending).toStrictEqual([{ ...edit, chart: replacement }]);
    expect(next.collection).toStrictEqual(collection);
  });

  it('returns the saved download when nothing is withdrawn', () => {
    const queued = { ...annotated, pending };
    const targets = { ...manifest, annotationTargets: [{ chart, pdfs: [part.id] }] };

    expect(reconcile(download, manifest)).toBe(download);
    expect(reconcile(queued, targets)).toBe(queued);
  });

  it('reports a re-pinned edit even when every list keeps its length', () => {
    const edit = { ...item, chart, previous: null };
    const replacement = { ...chart, pin: { ...chart.pin, entryId: 'replacement' } };
    const next = reconcile(
      { ...annotated, pending: [edit] },
      { ...manifest, annotationTargets: [{ chart: replacement, pdfs: [part.id] }] },
    );

    expect(next.pending).toStrictEqual([{ ...edit, chart: replacement }]);
    expect(next.annotations).toHaveLength(1);
  });

  it('discards withdrawn files and revisions', () => {
    const next = reconcile(download, { ...manifest, attachments: ['link'] });

    expect(next.stale).toBeTruthy();
    expect(next.files.size).toBe(0);
    expect(next.charts[0]?.attachments).toStrictEqual([link]);
    expect(
      reconcile(download, { ...manifest, revisions: [], attachments: [] }).charts,
    ).toStrictEqual([]);
  });
});
