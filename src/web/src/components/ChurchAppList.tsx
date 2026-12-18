'use client';

import { Alert } from '@sundae/ui-web/components/alert';
import { Button } from '@sundae/ui-web/components/button';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@sundae/ui-web/components/item';
import { Status } from '@sundae/ui-web/components/status';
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
      <h2 className="text-heading-2 text-heading">{t('apps_heading')}</h2>
      <p className="mt-1 text-body-sm text-subtle-foreground">{t('apps_description')}</p>
      {error && (
        <Alert variant="destructive" className="mt-3">
          {error}
        </Alert>
      )}
      <ItemGroup className="mt-3">
        {props.apps.map((app) => (
          <Item key={app.id}>
            <ItemContent className="basis-52">
              <ItemTitle>{tApp(app.nameTransKey)}</ItemTitle>
              <ItemDescription>{tApp(app.descriptionTransKey)}</ItemDescription>
            </ItemContent>
            <Status variant={app.enabled ? 'success' : 'neutral'}>
              {app.enabled ? t('app_enabled') : t('app_disabled')}
            </Status>
            {props.canManage && (
              <Button
                variant="outline"
                size="sm"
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
                <span className="sr-only">{tApp(app.nameTransKey)}</span>
              </Button>
            )}
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
};
