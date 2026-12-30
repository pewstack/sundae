'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useState, useTransition } from 'react';
import { useTranslations } from 'use-intl';
import type { ChurchActions } from '../../contracts';
import { timezoneOptions } from '../../validations/Timezone';

export function ChurchTimezone(props: {
  timezone: string;
  onSave: ChurchActions['setChurchTimezone'];
}) {
  const t = useTranslations('Churches');
  const [timezone, setTimezone] = useState(props.timezone);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const changed = timezone !== props.timezone;

  function save() {
    setFailed(false);
    startTransition(async () => {
      try {
        await props.onSave(timezone);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-end gap-3" data-unsaved={changed || undefined}>
      <Field label={t('timezone')}>
        <NativeSelect
          value={timezone}
          disabled={pending}
          onChange={(event) => {
            setTimezone(event.target.value);
            setFailed(false);
          }}
        >
          {timezoneOptions(props.timezone).map((zone) => (
            <NativeSelectOption key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Button variant="outline" loading={pending} disabled={!changed} onClick={save}>
        {t('save_timezone')}
      </Button>
      {failed && <Alert variant="destructive">{t('generic_error')}</Alert>}
    </div>
  );
}
