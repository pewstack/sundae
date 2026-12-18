'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { appCatalog } from '@/libs/Apps';
import { setChurchAppAction } from '@/libs/ChurchActions';

type CatalogApp = (typeof appCatalog)['apps'][number];

/** An app the deployment offers, with whether the active church runs it. */
export type ChurchApp = Pick<CatalogApp, 'id' | 'nameTransKey' | 'descriptionTransKey'> & {
  enabled: boolean;
};

export const ChurchAppList = (props: {
  churchId: string;
  apps: ChurchApp[];
  canManage: boolean;
}) => {
  const t = useTranslations('Churches');
  const tApp = useTranslations();
  const [error, setError] = useState<string | null>(null);

  return (
    <section>
      <h2 className="text-lg font-bold text-gray-700">{t('apps_heading')}</h2>
      <p className="mt-1 text-sm text-gray-500">{t('apps_description')}</p>
      {error && <div className="mt-1 text-xs text-red-500 italic">{error}</div>}
      <ul className="mt-2 flex flex-col gap-2">
        {props.apps.map((app) => (
          <li key={app.id} className="flex items-center gap-3 text-sm">
            <span className="font-bold text-gray-700">{tApp(app.nameTransKey)}</span>
            <span className="text-xs text-gray-500">{tApp(app.descriptionTransKey)}</span>
            {props.canManage && (
              <button
                type="button"
                className="text-xs text-blue-700 hover:underline"
                onClick={async () => {
                  setError(null);

                  try {
                    await setChurchAppAction({
                      churchId: props.churchId,
                      appId: app.id,
                      enabled: !app.enabled,
                    });
                  } catch {
                    setError(t('generic_error'));
                  }
                }}
              >
                {app.enabled ? t('disable_button') : t('enable_button')}
              </button>
            )}
            <span className={app.enabled ? 'text-xs text-green-600' : 'text-xs text-gray-400'}>
              {app.enabled ? t('app_enabled') : t('app_disabled')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};
