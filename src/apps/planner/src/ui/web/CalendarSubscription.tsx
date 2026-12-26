import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { CalendarSyncIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { CalendarAction, CalendarLink } from '../../contracts';

function CopyLink(props: { url: string }) {
  const t = useTranslations('Planner');
  const [message, setMessage] = useState<'copied' | 'copy_manually'>();
  return (
    <div className="grid min-w-0 gap-2">
      <p className="text-caption">{t('calendar_once')}</p>
      <Field label={t('calendar_url')}>
        <Input
          readOnly
          value={props.url}
          onFocus={(event) => {
            event.target.select();
          }}
        />
      </Field>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(props.url);
            setMessage('copied');
          } catch {
            setMessage('copy_manually');
          }
        }}
      >
        {t('copy_link')}
      </Button>
      <output className="text-caption text-primary">{message && t(message)}</output>
    </div>
  );
}

export function CalendarSubscription(props: {
  generation: string | null;
  onCalendar: CalendarAction;
}) {
  const t = useTranslations('Planner');
  const [generation, setGeneration] = useState(props.generation);
  const [link, setLink] = useState<CalendarLink>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<'failed' | 'revoked'>();

  // The action can return the new link before or after its refreshed schedule.
  if (generation !== props.generation) {
    setGeneration(props.generation);
    if (link && link.generation !== props.generation) {
      setLink(undefined);
    }
  }

  async function change(operation: 'generate' | 'revoke') {
    setBusy(true);
    setLink(undefined);
    setMessage(undefined);
    const result = await props.onCalendar(operation).catch(() => null);
    if (result && result !== 'revoked') {
      setLink(result);
    } else {
      setMessage(result ?? 'failed');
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
      {props.generation && <p className="text-caption text-primary">{t('calendar_active')}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          loading={busy}
          onClick={() => {
            void change('generate');
          }}
        >
          {t(props.generation ? 'regenerate' : 'generate')}
        </Button>
        {props.generation && (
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
      {link && link.generation === props.generation && (
        <CopyLink key={link.generation} url={link.url} />
      )}
      {message === 'failed' && <Alert variant="destructive">{t('failed')}</Alert>}
      {message === 'revoked' && !props.generation && (
        <output className="text-caption text-primary">{t('revoked')}</output>
      )}
    </section>
  );
}
