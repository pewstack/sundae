import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { Annotation, AnnotationEdit } from '../../Annotations';
import type {
  CollectionDownloads,
  DownloadHost,
  Preferences,
  SongAttachment,
  SongsActions,
} from '../../contracts';
import { displaySettings } from '../../Downloads';
import { finishedEdit, newEdit } from '../../Editing';
import messages from '../../locales/en.json';
import { defaultPreferences } from '../../Preferences';
import { createCollection } from '../../Rehearsal';
import { AnnotationLayer } from './AnnotationLayer';
import { DownloadControls } from './DownloadControls';
import {
  clearDownloads,
  discardAnnotation,
  queueAnnotation,
  removeDownload,
  savedCollections,
  saveDownload,
  updateDownloadedAnnotations,
  watchDownloads,
} from './DownloadStore';

async function setup() {
  const song = {
    ...finishedEdit(newEdit({ defaultName: 'Acoustic' })),
    title: 'Daybreak',
    revisionId: 'old',
    revision: 1,
    publishedAt: '2026-01-01',
    publishedBy: 'Sam',
    archived: false,
  };
  const another = { ...song, title: 'Sunset', revisionId: 'another' };
  const entry = { id: 'first', revisionId: song.revisionId, key: song.key };
  const next = { id: 'next', revisionId: another.revisionId, key: another.key };
  const collection = { ...createCollection({ title: 'Friday' }), entries: [entry, next] };
  const scope = { userId: 'sam', churchId: 'north', organizationId: 'org' };
  const preferences = { ...defaultPreferences, capos: { first: 0, next: 0 } };
  const edit: AnnotationEdit = {
    chart: { revisionId: 'old', pin: { collectionId: collection.id, entryId: entry.id } },
    id: 'note',
    token: 'first',
    previous: null,
    mark: { kind: 'note', section: null, color: 'blue', text: 'Count in' },
  };
  const otherChart = {
    revisionId: another.revisionId,
    pin: { collectionId: collection.id, entryId: next.id },
  };
  const manifest = {
    version: collection.version,
    preferences,
    revisions: ['old', 'another'],
    attachments: [],
    annotationTargets: [
      { chart: edit.chart, pdfs: [] },
      { chart: otherChart, pdfs: [] },
    ],
  };
  const check = vi.fn<DownloadHost['check']>().mockResolvedValue(manifest);
  const saveAnnotation = vi.fn<DownloadHost['saveAnnotation']>().mockResolvedValue('ok');
  const host: CollectionDownloads = {
    scope,
    check,
    saveAnnotation,
    account: () => scope.userId,
    workspace: () => '/org/north/songs/collections',
    prepare: async () => {
      await Promise.resolve();
    },
    file: vi.fn<CollectionDownloads['file']>(),
  };
  const snapshot = {
    charts: [song, another],
    collections: [collection],
    preferences,
    pinnedIds: [],
    arrangements: [],
  };
  const read = vi
    .fn<SongsActions['read']>()
    .mockResolvedValue({ status: 'ok', canEdit: false, snapshot });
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
  return {
    host,
    check,
    saveAnnotation,
    edit,
    current,
    manifest,
    hasLock,
    snapshot,
    read,
    collection,
    otherChart,
  };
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

describe(saveDownload, () => {
  afterEach(clearDownloads);

  it('finds and removes a download after the address gains a locale segment', async () => {
    const { host, current, collection } = await setup();
    const original = window.location.href;
    window.history.pushState(null, '', '/sv/org/north/songs/collections');
    try {
      const download = await current();

      expect(download.collection.id).toBe(collection.id);

      await removeDownload(download);

      await expect(savedCollections(host)).resolves.toStrictEqual([]);
    } finally {
      window.history.replaceState(null, '', original);
    }
  });

  it('keeps a recording after a failed request until it is withdrawn', async () => {
    const { host, check, manifest, read, snapshot, collection, current } = await setup();
    const recording: SongAttachment = {
      id: 'mp3',
      revisionId: 'old',
      name: 'Guide',
      key: null,
      source: { kind: 'audio', size: 3, contentType: 'audio/mpeg', objectKey: 'guide' },
    };
    const charts = snapshot.charts.map((song) =>
      song.revisionId === recording.revisionId ? { ...song, attachments: [recording] } : song,
    );
    read.mockResolvedValue({ status: 'ok', canEdit: false, snapshot: { ...snapshot, charts } });
    check.mockResolvedValue({ ...manifest, attachments: [recording.id] });
    const file = vi.mocked(host.file);
    file.mockResolvedValueOnce(new Blob(['MP3'], { type: 'audio/mpeg' }));
    file.mockRejectedValue(new Error('Offline'));
    const options = { host, id: collection.id, read };
    await saveDownload(options);
    const saved = await current();

    expect(saved.files.has(recording.id)).toBeTruthy();

    await saveDownload(options);

    expect(file).toHaveBeenCalledTimes(2);

    const refreshed = await current();

    await expect(refreshed.files.get(recording.id)?.text()).resolves.toBe('MP3');

    read.mockResolvedValue({ status: 'ok', canEdit: false, snapshot });
    check.mockResolvedValue(manifest);
    await saveDownload(options);
    const withdrawn = await current();

    expect(withdrawn.files.size).toBe(0);
  });
});

describe(DownloadControls, () => {
  afterEach(clearDownloads);

  it('clears the stale warning after refresh and detects later settings and mark changes', async () => {
    const { host, check, manifest, read, snapshot, collection, current } = await setup();
    const note: Annotation = {
      revisionId: 'old',
      id: 'note',
      token: 'first',
      mark: { kind: 'note', section: null, color: 'blue', text: 'Count in' },
    };
    const controls = (preferences: Preferences, items: Annotation[]) => (
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <AnnotationLayer
          items={items}
          onSave={async (edit) => await host.saveAnnotation(host.scope, edit)}
        >
          <DownloadControls
            host={host}
            collection={collection}
            snapshot={{ ...snapshot, preferences }}
            read={read}
          />
        </AnnotationLayer>
      </IntlProvider>
    );
    const items: Annotation[] = [];
    const view = await render(controls(snapshot.preferences, items));
    const ready = page.getByText(messages.Songs.download_ready);
    const stale = page.getByText(messages.Songs.download_stale);

    await expect.element(ready).toBeVisible();

    const latest = {
      ...collection,
      version: collection.version + 1,
      entries: collection.entries.toReversed(),
    };
    const preferences = displaySettings(latest, snapshot.preferences);
    read.mockResolvedValue({
      status: 'ok',
      canEdit: false,
      snapshot: { ...snapshot, collections: [latest], preferences, annotations: [note] },
    });
    check.mockResolvedValue({
      ...manifest,
      version: latest.version,
      preferences,
      annotationTokens: [note.token],
    });
    syncOnce(host);

    await expect.element(stale).toBeVisible();

    await page.getByRole('button', { name: 'Refresh download' }).click();

    await expect.poll(current).toMatchObject({ collection: latest, stale: false });
    await expect.element(ready).toBeVisible();

    await view.rerender(controls({ ...snapshot.preferences, large: true }, items));

    await expect.element(stale).toBeVisible();

    await view.rerender(controls(preferences, [note]));

    await expect.element(ready).toBeVisible();

    await view.rerender(controls(preferences, [{ ...note, token: 'second' }]));

    await expect.element(stale).toBeVisible();
  });
});

describe(queueAnnotation, () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await clearDownloads();
  });

  it('syncs independent marks in order across songs while a conflicting mark stays queued', async () => {
    const { host, current, saveAnnotation, edit, second, otherChart } = await queuedEdits();
    const other = { ...edit, id: 'other', token: 'other' };
    const anotherSong = { ...edit, chart: otherChart, token: 'another' };
    const update = { ...other, previous: other.token, token: 'update' };
    const offline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await queueAnnotation(host, await current(), other);
    await queueAnnotation(host, await current(), anotherSong);
    await queueAnnotation(host, await current(), update);
    offline.mockRestore();
    saveAnnotation.mockResolvedValueOnce('conflict');
    syncOnce(host);

    await expect.poll(current).toMatchObject({ pending: [{ ...edit, conflict: true }, second] });

    const later = { ...edit, id: 'later', token: 'later' };
    await queueAnnotation(host, await current(), later);

    await expect.poll(current).toMatchObject({ pending: [{ ...edit, conflict: true }, second] });
    expect(saveAnnotation.mock.calls.map(([, item]) => item)).toStrictEqual([
      edit,
      other,
      anotherSong,
      update,
      later,
    ]);
  });

  it('shows the latest local text and discards only that mark without writing to the server', async () => {
    const { host, current, edit, saveAnnotation, snapshot, read, collection } = await queuedEdits();
    saveAnnotation.mockResolvedValueOnce('conflict');
    syncOnce(host);

    await expect
      .poll(current)
      .toMatchObject({ pending: [{ conflict: true }, { token: 'second' }] });

    const online = { ...edit, id: 'online', token: 'online' };
    await updateDownloadedAnnotations(host, online);
    const offline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const other = { ...edit, id: 'other', token: 'other' };
    await queueAnnotation(host, await current(), other);
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <DownloadControls host={host} collection={collection} snapshot={snapshot} read={read} />
      </IntlProvider>,
    );
    const text = page.getByRole('textbox', { name: 'Performance note' });

    await expect.element(page.getByText('Song 1 of 2 · Daybreak · v1')).toBeVisible();
    await expect.element(text).toHaveValue('Count four');
    await expect.element(text).toHaveAttribute('readonly');

    await page.getByRole('button', { name: 'Discard local edits to this mark' }).click();

    await expect.poll(current).toMatchObject({
      pending: [other],
      annotations: [{ token: online.token }, { token: other.token }],
      stale: true,
    });
    expect(saveAnnotation).toHaveBeenCalledOnce();
    await expect
      .element(page.getByText(messages.Songs.annotation_sync_conflict))
      .not.toBeInTheDocument();

    const refresh = page.getByRole('button', { name: 'Refresh download' });

    await expect.element(refresh).toBeDisabled();

    offline.mockRestore();
    syncOnce(host);

    await expect.element(refresh).toBeEnabled();
    expect(saveAnnotation.mock.calls.map(([, item]) => item)).toStrictEqual([edit, other]);
  });

  it('protects edits added in another tab after the conflict appeared', async () => {
    const { host, current, saveAnnotation, second } = await queuedEdits();
    saveAnnotation.mockResolvedValueOnce('conflict');
    syncOnce(host);

    await expect.poll(current).toMatchObject({ pending: [{ conflict: true }, second] });

    const download = await current();
    const third = { ...second, token: 'third', previous: second.token };
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    await expect(queueAnnotation(host, download, third)).resolves.toBe('ok');
    await expect(discardAnnotation({ host, download, edit: second })).resolves.toBeFalsy();
    await expect(current()).resolves.toMatchObject({
      pending: [{ conflict: true }, second, third],
      annotations: [{ token: third.token }],
    });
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
