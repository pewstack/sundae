'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { ItemActions } from '@sundae/design-system/components/item';
import { Status } from '@sundae/design-system/components/status';
import { useState, useTransition } from 'react';
import { useTranslations } from 'use-intl';
import type { ChurchActions, ChurchApp } from '../../contracts';

export function ChurchAppControls(props: {
  churchId: string;
  app: Pick<ChurchApp, 'id' | 'name' | 'enabled'>;
  setChurchApp?: ChurchActions['setChurchApp'];
}) {
  const t = useTranslations('Churches');
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function toggle() {
    setFailed(false);
    startTransition(async () => {
      try {
        await props.setChurchApp?.({
          churchId: props.churchId,
          appId: props.app.id,
          enabled: !props.app.enabled,
        });
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <ItemActions className="ms-0 gap-3">
      <Status aria-live="polite" variant={props.app.enabled ? 'success' : 'neutral'}>
        {props.app.enabled ? t('app_enabled') : t('app_disabled')}
      </Status>
      {props.setChurchApp && (
        <Button variant="outline" size="sm" loading={pending} onClick={toggle}>
          {props.app.enabled ? t('disable_button') : t('enable_button')}
          <span className="sr-only">{props.app.name}</span>
        </Button>
      )}
      {failed && (
        <Alert variant="destructive">{t('app_update_error', { app: props.app.name })}</Alert>
      )}
    </ItemActions>
  );
}
