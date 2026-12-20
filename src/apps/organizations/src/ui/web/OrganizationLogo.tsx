'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Avatar, AvatarImage, AvatarFallback } from '@sundae/design-system/components/avatar';
import { Button } from '@sundae/design-system/components/button';
import { Building2Icon, UploadIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';

export function OrganizationMark(props: { logo?: string | null; small?: boolean }) {
  const t = useTranslations('Organization');
  return (
    <Avatar className={props.small ? 'size-6 rounded-sm' : 'size-16 rounded-lg'}>
      {props.logo && (
        <AvatarImage
          src={props.logo}
          alt={t('logo')}
          className="object-contain"
          referrerPolicy="no-referrer"
        />
      )}
      <AvatarFallback>
        <Building2Icon aria-hidden="true" className={props.small ? 'size-4' : 'size-7'} />
      </AvatarFallback>
    </Avatar>
  );
}

// Store a small, re-encoded image in the organization's existing logo field.
async function readLogo(file: File) {
  if (
    file.size > 5 * 1024 * 1024 ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
  ) {
    throw new Error('Unsupported logo');
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(192 / image.width, 192 / image.height, 1);
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Image conversion unavailable');
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.9);
  } finally {
    image.close();
  }
}

export function OrganizationLogo(props: {
  value: string | null;
  disabled: boolean;
  onChange: (logo: string | null) => void;
  onPending: (value: boolean) => void;
}) {
  const t = useTranslations('Organization');
  const fileInput = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid gap-2">
      <span className="text-label">{t('logo')}</span>
      <div className="flex flex-wrap items-center gap-3">
        <OrganizationMark logo={props.value} />
        <div className="grid gap-1">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              aria-label={t('logo')}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) {
                  return;
                }
                event.target.value = '';
                setFailed(false);
                props.onPending(true);
                try {
                  props.onChange(await readLogo(file));
                } catch {
                  setFailed(true);
                }
                props.onPending(false);
              }}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={props.disabled}
              onClick={() => {
                fileInput.current?.click();
              }}
            >
              <UploadIcon aria-hidden="true" />
              {props.value ? t('change_logo') : t('upload_logo')}
            </Button>
            {props.value && (
              <Button
                size="sm"
                variant="ghost"
                disabled={props.disabled}
                onClick={() => {
                  setFailed(false);
                  props.onChange(null);
                }}
              >
                {t('remove_logo')}
              </Button>
            )}
          </div>
          <p className="text-caption text-subtle-foreground">{t('logo_hint')}</p>
        </div>
      </div>
      {failed && <Alert variant="destructive">{t('logo_error')}</Alert>}
    </div>
  );
}
