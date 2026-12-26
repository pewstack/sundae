import { Button } from '@sundae/design-system/components/button';
import { DownloadIcon, EyeIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { MediaFile } from '../../contracts';

function Preview(props: { file: MediaFile }) {
  const { url, contentType, filename } = props.file;
  const [failed, setFailed] = useState(false);
  const t = useTranslations('Planner');
  const media = {
    src: url,
    onError: () => {
      setFailed(true);
    },
    className: 'max-h-[55dvh] w-full object-contain',
  };
  if (failed) {
    return <output>{t('media_fallback')}</output>;
  }
  if (contentType.startsWith('image/')) {
    // oxlint-disable-next-line next/no-img-element -- The image proxy must never cache private files.
    return <img {...media} alt={filename} />;
  }
  if (contentType.startsWith('audio/')) {
    // oxlint-disable-next-line jsx-a11y/media-has-caption -- User-uploaded tracks have no separate captions file.
    return <audio controls {...media} aria-label={filename} />;
  }
  if (contentType.startsWith('video/')) {
    // oxlint-disable-next-line jsx-a11y/media-has-caption -- The player preserves any embedded captions.
    return <video controls playsInline {...media} aria-label={filename} />;
  }
  return null;
}

export function MediaFileView(props: { file: MediaFile }) {
  const { file } = props;
  const t = useTranslations('Planner');
  const format = useFormatter();
  const [show, setShow] = useState(false);
  const preview = file.contentType !== 'application/octet-stream';
  const unit = file.size < 1024 * 1024 ? 'kilobyte' : 'megabyte';
  const size = format.number(file.size / (unit === 'kilobyte' ? 1000 : 1_000_000), {
    style: 'unit',
    unit,
    maximumFractionDigits: 2,
  });
  return (
    <div className="grid min-w-0 gap-1 text-body-sm wrap-anywhere">
      <span>
        {file.filename} · {t('media_version', { number: file.revision })} · {size}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {file.contentType === 'application/pdf' ? (
          <Button asChild size="sm" variant="outline">
            <a href={file.url} target="_blank" rel="noreferrer">
              {t('media_pdf')}
            </a>
          </Button>
        ) : (
          preview && (
            <Button
              variant="outline"
              size="sm"
              className="min-h-control"
              aria-expanded={show}
              onClick={() => {
                setShow(!show);
              }}
            >
              <EyeIcon aria-hidden="true" />
              {t(show ? 'close' : 'media_preview')}
            </Button>
          )
        )}
        <Button asChild size="sm" variant="link">
          <a href={`${file.url}?download=1`} download={file.filename}>
            <DownloadIcon aria-hidden="true" />
            {t('media_download')}
          </a>
        </Button>
        {!preview && <span className="text-caption">{t('media_fallback')}</span>}
      </div>
      {show && <Preview file={file} />}
    </div>
  );
}
