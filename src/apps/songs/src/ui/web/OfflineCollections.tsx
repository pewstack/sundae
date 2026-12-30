'use client';

import { Button } from '@sundae/design-system/components/button';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';
import { shapesFor, transposeChart } from '../../Chart';
import type { DownloadHost, PreferenceEdit } from '../../contracts';
import type { Download } from '../../Downloads';
import { collectionSongs } from '../../Library';
import { applyPreference } from '../../Preferences';
import { AnnotationLayer } from './AnnotationLayer';
import { CollectionPicker } from './Collections';
import { DownloadStatus } from './DownloadControls';
import {
  queueAnnotation,
  observeDownloads,
  removeDownload,
  savedCollections,
} from './DownloadStore';
import { PersonalControls } from './PersonalControls';
import { Practice, RecordingContext } from './Practice';
import { PrivateChart } from './PrivateChart';
import { Credits } from './SongActions';
import { SongAttachments } from './SongAttachments';
import { Stage } from './Stage';

function SavedChart(props: { download: Download; entry?: string; onSelect: (id: string) => void }) {
  const t = useTranslations('Songs');
  const { download, onSelect } = props;
  const [stage, setStage] = useState(false);
  // Hold the order and pins for this reading session. A background check can withdraw
  // a file or the entire collection, but a revision change must not turn a page.
  const [session, setSession] = useState(() => ({
    items: collectionSongs(download.collection, download.charts),
    preferences: download.preferences,
  }));
  const { items, preferences } = session;
  const [first] = items;
  const active = props.entry ? items.find((item) => item.id === props.entry) : first;
  function edit(change: PreferenceEdit) {
    setSession((current) => ({
      ...current,
      preferences: applyPreference(current.preferences, change),
    }));
  }
  if (!active) {
    return (
      <>
        <p role="alert">{t('missing_record')}</p>
        {first && (
          <Button
            variant="outline"
            onClick={() => {
              onSelect(first.id);
            }}
          >
            {t('back')}
          </Button>
        )}
      </>
    );
  }
  const { id, song, key } = active;
  const capo = preferences.capos[id] ?? 0;
  const shapes = shapesFor(key, capo);
  return (
    <>
      <NativeSelect
        aria-label={t('chart')}
        value={id}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        {items.map((item, index) => (
          <NativeSelectOption key={item.id} value={item.id}>
            {index + 1} · {item.song.title} · {item.key}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <article className="@container grid min-w-0 gap-4 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-heading-2 text-heading">{song.title}</h2>
            <p className="text-body-sm">
              {t('arrangement_revision', { name: song.arrangement, revision: song.revision })}
            </p>
            <p className="text-label text-primary">{t('part', { shapes, capo, key })}</p>
          </div>
          <Stage
            open={stage}
            onOpenChange={setStage}
            key={id}
            items={items}
            selected={id}
            performanceKey={key}
            preferences={preferences}
            onPreferences={edit}
            inCollection
            collectionId={download.collection.id}
            download={download.files}
            onSelect={onSelect}
          />
        </div>
        <Credits song={song} />
        <PersonalControls id={id} preferences={preferences} onPreferences={edit} />
        <SongAttachments
          song={song}
          download={download.files}
          pin={{ collectionId: download.collection.id, entryId: id }}
          canEdit={false}
          performanceKey={key}
        />
        {!stage && <Practice key={id} song={song} performanceKey={key} />}
        <PrivateChart
          target={{
            revisionId: song.revisionId,
            pin: { collectionId: download.collection.id, entryId: id },
          }}
          chart={transposeChart(song.chart, { from: song.key, to: shapes })}
          sequence={active.sequence}
          large={preferences.large}
          chords={preferences.chords}
        />
      </article>
    </>
  );
}

export function OfflineCollections(props: { host: DownloadHost }) {
  const t = useTranslations('Songs');
  const { host } = props;
  const [downloads, setDownloads] = useState<Download[]>();
  const [view, setView] = useState<{ collection?: string; entry?: string }>({});
  const [online, setOnline] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    async function update() {
      const saved = await savedCollections(host).catch(() => null);
      if (saved) {
        const params = new URLSearchParams(window.location.search);
        setView({
          collection: params.get('collection') ?? undefined,
          entry: params.get('song') ?? undefined,
        });
        setDownloads(saved);
        setOnline(navigator.onLine);
      } else {
        setFailed(true);
      }
    }
    function check() {
      setOnline(navigator.onLine);
      const user = host.account();
      setDownloads((current) => current?.filter((item) => item.scope.userId === user));
    }
    void update();
    const stop = observeDownloads(update);
    const timer = window.setInterval(check, 30_000);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      stop();
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, [host]);

  function select(collection: string, entry?: string) {
    const query = new URLSearchParams({ collection });
    if (entry) {
      query.set('song', entry);
    }
    window.history.replaceState(null, '', `?${query}`);
    setView({ collection, entry });
  }

  const current = view.collection
    ? downloads?.find((item) => item.collection.id === view.collection)
    : downloads?.[0];
  return (
    <main
      data-songs-reader=""
      data-private=""
      className="mx-auto grid max-w-3xl gap-4 p-4 wrap-anywhere sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-heading-1 text-heading">{t('downloads')}</h1>
        {online && (
          <Button
            variant="outline"
            onClick={() => {
              window.location.reload();
            }}
          >
            {t('download_online')}
          </Button>
        )}
      </div>
      {failed && <p role="alert">{t('download_failed')}</p>}
      {!downloads && !failed && <output>{t('loading')}</output>}
      {downloads && !current && (
        <>
          <p role="alert">{t('download_unavailable')}</p>
          {downloads.map(({ collection }) => (
            <Button
              key={collection.id}
              variant="outline"
              onClick={() => {
                select(collection.id);
              }}
            >
              {collection.title}
            </Button>
          ))}
        </>
      )}
      {downloads && current && (
        <>
          <CollectionPicker
            current={current.collection}
            collections={downloads.map((item) => item.collection)}
            onChange={(id) => {
              select(id);
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DownloadStatus host={host} download={current} />
            <Button
              variant="ghost"
              onClick={async () => {
                await removeDownload(current).catch(() => {
                  setFailed(true);
                });
              }}
            >
              {t('download_remove')}
            </Button>
          </div>
          <p className="text-body-sm text-subtle-foreground">{t('download_temporary')}</p>
          <AnnotationLayer
            items={current.annotations}
            onSave={async (edit) => await queueAnnotation(host, current, edit)}
          >
            <RecordingContext value={current}>
              <SavedChart
                key={current.collection.id}
                download={current}
                entry={view.entry}
                onSelect={(id) => {
                  select(current.collection.id, id);
                }}
              />
            </RecordingContext>
          </AnnotationLayer>
        </>
      )}
    </main>
  );
}
