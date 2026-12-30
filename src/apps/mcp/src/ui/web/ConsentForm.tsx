'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { ConsentRequest, McpConsentActions } from '../../contracts';

export const ConsentForm = (props: {
  /** The pending request, or `null` when the page was opened without one. */
  request: ConsentRequest | null;
  actions: McpConsentActions;
  /** Follows the answer wherever the authorization server points. */
  onDecided: (url: string) => void;
}) => {
  const t = useTranslations('McpConsent');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const name = props.request?.clientName ?? t('unnamed_tool');

  const decide = async (accept: boolean) => {
    setError(null);
    setPending(true);

    try {
      const { url } = await props.actions.decide({ accept });
      props.onDecided(url);
    } catch {
      setError(t('generic_error'));
      setPending(false);
    }
  };

  if (props.request === null) {
    return <p className="text-body-sm text-subtle-foreground">{t('invalid_request')}</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-heading-2 text-heading">{t('heading', { tool: name })}</h1>
        <p className="mt-1 text-body-sm text-subtle-foreground">{t('description')}</p>
      </div>
      <Alert>{t('data_leaves_warning')}</Alert>
      {props.request.scopes.length > 0 && (
        <div>
          <h2 className="text-body-sm font-medium text-heading">{t('scopes_heading')}</h2>
          <ul className="mt-1 list-disc ps-5 text-body-sm text-subtle-foreground">
            {props.request.scopes.map((scope) => (
              <li key={scope}>{scope}</li>
            ))}
          </ul>
        </div>
      )}
      {props.request.clientUri && (
        <p className="text-body-sm text-subtle-foreground">
          {t('client_uri', { uri: props.request.clientUri })}
        </p>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex gap-2">
        <Button
          disabled={pending}
          onClick={async () => {
            await decide(true);
          }}
        >
          {t('allow_button')}
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={async () => {
            await decide(false);
          }}
        >
          {t('deny_button')}
        </Button>
      </div>
    </section>
  );
};
