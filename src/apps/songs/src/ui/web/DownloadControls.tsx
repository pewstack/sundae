import { Button } from '@sundae/design-system/components/button';
import { CloudDownloadIcon, RefreshCwIcon, Trash2Icon } from 'lucide-react';
import { use, useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Collection, CollectionDownloads, SongsActions, SongsSnapshot } from '../../contracts';
import { belongsTo, changed, displaySettings, downloadFiles, missingItems } from '../../Downloads';
import type { Download } from '../../Downloads';
import { AnnotationContext } from './AnnotationLayer';
import { observeDownloads, removeDownload, savedCollections, saveDownload } from './DownloadStore';

export function DownloadStatus(props: { download: Download; stale?: boolean }) {
  const t = useTranslations('Songs');
  const format = useFormatter();
  const { download } = props;
  const missing = missingItems(download);
  const bytes = [...download.files.values()].reduce(
    (size, blob) => size + blob.size,
    new Blob([JSON.stringify(download)]).size,
  );
  return (
    <output className="grid gap-1 text-body-sm" aria-live="polite">
      <strong>
        {props.stale || download.stale
          ? t('download_stale')
          : t(
              missing.entries.length || missing.files.length
                ? 'download_partial'
                : 'download_ready',
            )}
      </strong>
      {!!download.pending?.length && (
        <span className="print:hidden">
          {t(download.conflict ? 'annotation_sync_conflict' : 'annotation_pending')}
        </span>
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
  );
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
  const layer = use(AnnotationContext);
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
  const stale =
    saved &&
    changed(saved, {
      version: collection.version,
      annotationTokens: layer?.items.map((item) => item.token),
      revisions: collection.entries.map((entry) => entry.revisionId),
      preferences: displaySettings(collection, snapshot.preferences),
      attachments: downloadFiles(snapshot.charts).map((item) => item.id),
    });

  async function change(remove?: Download) {
    setPending(true);
    setFailed(false);
    try {
      await (remove ? removeDownload(remove) : saveDownload({ host, id, read: props.read }));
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
      {saved && <DownloadStatus download={saved} stale={stale} />}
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
