import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { CalendarSyncIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { CalendarAction } from '../../contracts';

export function CalendarSubscription(props: { active: boolean; onCalendar: CalendarAction }) {
  const t = useTranslations('Planner');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<'failed' | 'copied' | 'copy_manually' | 'revoked'>();
  async function change(operation: 'generate' | 'revoke') {
    setBusy(true);
    setMessage(undefined);
    const result = await props.onCalendar(operation).catch(() => null);
    setLink(result ?? '');
    if (result === null) {
      setMessage('failed');
    } else if (!result) {
      setMessage('revoked');
    }
    setBusy(false);
  }

  return (
    <section className="grid min-w-0 gap-2 border-t border-border pt-4">
      <h2 className="flex items-center gap-2 text-heading-3 text-heading">
        <CalendarSyncIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {t('private_calendar')}
      </h2>
      <p className="text-body-sm text-subtle-foreground">{t('calendar_hint')}</p>
      {props.active && <p className="text-caption text-primary">{t('calendar_active')}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          loading={busy}
          onClick={() => {
            void change('generate');
          }}
        >
          {t(props.active ? 'regenerate' : 'generate')}
        </Button>
        {props.active && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              void change('revoke');
            }}
          >
            {t('revoke')}
          </Button>
        )}
      </div>
      {link && props.active && (
        <div className="grid min-w-0 gap-2">
          <p className="text-caption">{t('calendar_once')}</p>
          <Field label={t('calendar_url')}>
            <Input
              readOnly
              value={link}
              onFocus={(event) => {
                event.target.select();
              }}
            />
          </Field>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setMessage('copied');
              } catch {
                setMessage('copy_manually');
              }
            }}
          >
            {t('copy_link')}
          </Button>
        </div>
      )}
      {message === 'failed' ? (
        <Alert variant="destructive">{t('failed')}</Alert>
      ) : (
        <output className="text-caption text-primary">{message && t(message)}</output>
      )}
    </section>
  );
}
