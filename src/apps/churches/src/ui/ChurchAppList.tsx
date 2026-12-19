'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@sundae/design-system/components/item';
import { Status } from '@sundae/design-system/components/status';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ChurchApp, ChurchUiActions } from './Contract';

export const ChurchAppList = (props: {
  churchId: string;
  apps: ChurchApp[];
  canManage: boolean;
  actions: ChurchUiActions;
}) => {
  const t = useTranslations('Churches');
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
        {props.apps
          .filter((app) => app.required !== true)
          .map((app) => (
            <Item key={app.id}>
              <ItemContent className="basis-52">
                <ItemTitle>{app.name}</ItemTitle>
                <ItemDescription>{app.description}</ItemDescription>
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
                      await props.actions.setChurchApp({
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
                  <span className="sr-only">{app.name}</span>
                </Button>
              )}
            </Item>
          ))}
      </ItemGroup>
    </section>
  );
};
