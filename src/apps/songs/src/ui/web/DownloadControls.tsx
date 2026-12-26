import { Button } from '@sundae/design-system/components/button';
import { Textarea } from '@sundae/design-system/components/textarea';
import { CloudDownloadIcon, RefreshCwIcon, Trash2Icon } from 'lucide-react';
import { use, useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { AnnotationEdit } from '../../Annotations';
import type {
  Collection,
  CollectionDownloads,
  DownloadHost,
  DownloadManifest,
  SongsActions,
  SongsSnapshot,
} from '../../contracts';
import {
  annotationKey,
  belongsTo,
  changed,
  displaySettings,
  downloadFiles,
  missingItems,
} from '../../Downloads';
import type { Download } from '../../Downloads';
import { AnnotationContext } from './AnnotationLayer';
import {
  discardAnnotation,
  observeDownloads,
  removeDownload,
  savedCollections,
  saveDownload,
} from './DownloadStore';

function AnnotationConflict(props: {
  host: DownloadHost;
  download: Download;
  edits: AnnotationEdit[];
}) {
  const t = useTranslations('Songs');
  const [failed, setFailed] = useState(false);
  const { host, download, edits } = props;
  const edit = edits.at(-1);
  if (!edit) {
    return null;
  }
  const { revisionId } = edit.chart;
  const song = download.charts.find((item) => item.revisionId === revisionId);
  const { entries } = download.collection;
  const position = entries.findIndex((entry) => entry.revisionId === revisionId) + 1;
  const mark = edits.findLast((item) => item.mark)?.mark;
  const file =
    mark &&
    mark.kind !== 'note' &&
    song?.attachments?.find((item) => item.id === mark.attachmentId);
  return (
    <div className="grid gap-1 border-t border-border pt-2">
      <strong>
        {t('position', { current: position, total: entries.length })}
        {song && ` · ${song.title} · ${t('revision', { number: song.revision })}`}
      </strong>
      {mark && mark.kind !== 'note' && (
        <span>
          {file && `${file.name} · `}
          {t('pdf_page', { number: mark.page })} · {t(mark.kind)} · {t(mark.color)}
        </span>
      )}
      {!edit.mark && <span>{t('annotation_deleted')}</span>}
      {mark && 'text' in mark && (
        <Textarea
          readOnly
          aria-label={t(mark.kind === 'note' ? 'performance_note' : 'text')}
          value={mark.text}
        />
      )}
      <Button
        variant="destructive-ghost"
        size="sm"
        onClick={async () => {
          const discarded = await discardAnnotation({ host, download, edit }).catch(() => false);
          setFailed(!discarded);
        }}
      >
        {t('annotation_discard')}
      </Button>
      {failed && <p role="alert">{t('download_failed')}</p>}
    </div>
  );
}

export function DownloadStatus(props: { host: DownloadHost; download: Download; stale?: boolean }) {
  const t = useTranslations('Songs');
  const format = useFormatter();
  const { download } = props;
  const groups = Map.groupBy(download.pending ?? [], annotationKey);
  const conflicts = [...groups.values()].filter(([edit]) => edit?.conflict);
  const missing = missingItems(download);
  const bytes = [...download.files.values()].reduce(
    (size, blob) => size + blob.size,
    new Blob([JSON.stringify(download)]).size,
  );
  return (
    <div className="grid min-w-0 gap-2 text-body-sm">
      <output className="grid gap-1" aria-live="polite">
        <strong>
          {props.stale || download.stale
            ? t('download_stale')
            : t(
                missing.entries.length || missing.files.length
                  ? 'download_partial'
                  : 'download_ready',
              )}
        </strong>
        {groups.size > conflicts.length && (
          <span className="print:hidden">{t('annotation_pending')}</span>
        )}
        {!!conflicts.length && (
          <span className="print:hidden">{t('annotation_sync_conflict')}</span>
        )}
        <span className="text-caption text-subtle-foreground">
          {format.dateTime(download.savedAt, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
          {format.number(bytes, { style: 'unit', unit: 'byte', notation: 'compact' })}
        </span>
        {!!missing.entries.length && (
          <span>{t('download_charts', { items: missing.entries.join(', ') })}</span>
        )}
        {!!missing.files.length && (
          <span>
            {t('download_files', { items: missing.files.map((file) => file.name).join(', ') })}
          </span>
        )}
        {!!missing.links.length && (
          <span>
            {t('download_links', { items: missing.links.map((link) => link.name).join(', ') })}
          </span>
        )}
      </output>
      {!!conflicts.length && (
        <div data-private="" className="grid gap-2 print:hidden">
          {conflicts.map((edits) => (
            <AnnotationConflict
              key={edits.at(-1)?.token}
              host={props.host}
              download={download}
              edits={edits}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type Dashboard = Pick<SongsSnapshot, 'charts' | 'preferences' | 'annotations'> & {
  collection: Collection;
};

type Refresh = {
  savedAt: number;
  manifest: DownloadManifest;
  base: Dashboard;
};

function downloadStale(options: { saved: Download; dashboard: Dashboard; refresh?: Refresh }) {
  const { saved, dashboard, refresh } = options;
  const { collection, charts, preferences, annotations } = dashboard;
  // Refresh verifies a new manifest without replacing an open chart. Use it only
  // for dashboard data that has not changed since the request started.
  const latest =
    refresh?.base.collection === collection && refresh.savedAt === saved.savedAt
      ? refresh
      : undefined;
  return changed(saved, {
    version: latest?.manifest.version ?? collection.version,
    revisions: latest?.manifest.revisions ?? collection.entries.map((entry) => entry.revisionId),
    preferences:
      latest && latest.base.preferences === preferences
        ? latest.manifest.preferences
        : displaySettings(latest ? saved.collection : collection, preferences),
    annotationTokens:
      latest && latest.base.annotations === annotations
        ? latest.manifest.annotationTokens
        : annotations?.map((item) => item.token),
    attachments:
      latest && latest.base.charts === charts
        ? latest.manifest.attachments
        : downloadFiles(charts).map((item) => item.id),
  });
}

export function DownloadControls(props: {
  host: CollectionDownloads;
  collection: Collection;
  snapshot: SongsSnapshot;
  read: SongsActions['read'];
}) {
  const t = useTranslations('Songs');
  const [saved, setSaved] = useState<Download>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const { host, collection, snapshot } = props;
  const { id } = collection;
  const annotations = use(AnnotationContext)?.items ?? snapshot.annotations;
  const { charts, preferences } = snapshot;
  const dashboard = { collection, charts, preferences, annotations };
  const [refresh, setRefresh] = useState<Refresh>();
  useEffect(() => {
    async function update() {
      const downloads = await savedCollections(host).catch(() => null);
      if (downloads) {
        setSaved(
          downloads.find((item) => belongsTo(item, host.scope) && item.collection.id === id),
        );
      } else {
        setFailed(true);
      }
    }
    void update();
    return observeDownloads(update);
  }, [host, id]);
  const stale = saved && downloadStale({ saved, dashboard, refresh });

  async function change(remove?: Download) {
    setPending(true);
    setFailed(false);
    try {
      if (remove) {
        await removeDownload(remove);
        setRefresh(undefined);
      } else {
        const result = await saveDownload({ host, id, read: props.read });
        setRefresh({ ...result, base: dashboard });
      }
    } catch {
      setFailed(true);
    }
    setPending(false);
  }

  if (!saved && !collection.entries.length) {
    return null;
  }

  return (
    <div data-songs-download="" className="grid gap-2 rounded-md border border-border p-3">
      {saved && <DownloadStatus host={host} download={saved} stale={stale} />}
      <div className="flex flex-wrap gap-1">
        <Button
          className="flex-1"
          variant="outline"
          disabled={pending || !collection.entries.length || Boolean(saved?.pending?.length)}
          onClick={() => {
            void change();
          }}
        >
          {saved ? <RefreshCwIcon aria-hidden="true" /> : <CloudDownloadIcon aria-hidden="true" />}
          {t(saved ? 'download_refresh' : 'download')}
        </Button>
        {saved && (
          <Button
            variant="ghost"
            size="icon"
            title={t('download_remove')}
            aria-label={t('download_remove')}
            disabled={pending}
            onClick={() => {
              void change(saved);
            }}
          >
            <Trash2Icon aria-hidden="true" />
          </Button>
        )}
      </div>
      {pending && <output className="text-body-sm">{t('downloading')}</output>}
      {failed && (
        <p role="alert" className="text-body-sm">
          {t('download_failed')}
        </p>
      )}
      <p className="text-caption text-subtle-foreground">{t('download_hint')}</p>
    </div>
  );
}
