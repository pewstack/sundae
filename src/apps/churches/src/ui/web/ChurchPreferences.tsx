'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { SettingsHeading, SettingsPage } from '@sundae/design-system/components/settings-page';
import { Status } from '@sundae/design-system/components/status';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import * as z from 'zod';
import type {
  ChurchPreferences as ChurchPreferencesSummary,
  ChurchPreferencesActions,
  ChurchResult,
} from '../../contracts';
import { ChurchCreateValidation } from '../../validations/ChurchCreateValidation';
import { ChurchLogo, ChurchMark } from './ChurchLogo';

const settingsSchema = ChurchCreateValidation.extend({ logo: z.string().nullable() });

export function ChurchPreferences(props: {
  church: ChurchPreferencesSummary;
  actions?: ChurchPreferencesActions;
}) {
  const t = useTranslations('Churches');
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState<'saved' | 'error' | 'logo_unsupported'>();
  const form = useForm({
    resolver: zodResolver(settingsSchema),
    values: props.church,
  });
  const submit = form.handleSubmit(async (data) => {
    if (!props.actions) {
      return;
    }
    setStatus(undefined);
    const result: ChurchResult = await props.actions.update(data).catch(() => ({ error: {} }));
    if (result.error) {
      setStatus(result.error.code === 'LOGO_UNSUPPORTED' ? 'logo_unsupported' : 'error');
      return;
    }
    form.reset(data, { keepFieldsRef: true });
    setStatus('saved');
  });
  const dirty = form.formState.isDirty;
  const busy = form.formState.isSubmitting || processing;

  if (!props.actions) {
    return (
      <SettingsPage>
        <SettingsHeading title={t('general')} />
        <div className="flex items-center gap-3">
          <ChurchMark logo={props.church.logo} />
          <div>
            <h2 className="text-heading-3 text-heading">{props.church.name}</h2>
            <p className="text-body-sm text-subtle-foreground">{t('read_only')}</p>
          </div>
        </div>
      </SettingsPage>
    );
  }

  return (
    <SettingsPage>
      <SettingsHeading title={t('general')} />
      <form
        className="grid max-w-lg grid-cols-1 gap-3"
        noValidate
        data-unsaved={dirty || undefined}
        onChange={() => {
          setStatus(undefined);
        }}
        onSubmit={submit}
      >
        <p className="text-subtle-foreground">{t('general_description')}</p>
        <Controller
          control={form.control}
          name="logo"
          render={({ field }) => (
            <ChurchLogo
              value={field.value}
              disabled={busy}
              onPending={setProcessing}
              onChange={(logo) => {
                setStatus(undefined);
                field.onChange(logo);
              }}
            />
          )}
        />
        <Field
          label={t('edit_name')}
          error={form.formState.errors.name && t('error_name_required')}
        >
          <Input required {...form.register('name')} />
        </Field>
        {status === 'error' && <Alert variant="destructive">{t('generic_error')}</Alert>}
        {status === 'logo_unsupported' && (
          <Alert variant="destructive">{t('logo_unsupported')}</Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            disabled={!dirty || processing}
            loading={form.formState.isSubmitting}
          >
            {t('save')}
          </Button>
          {dirty && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                form.reset(props.church, { keepFieldsRef: true });
                setStatus(undefined);
              }}
            >
              {t('discard')}
            </Button>
          )}
          <output>
            {dirty ? (
              <Status variant="warning">{t('unsaved')}</Status>
            ) : (
              status === 'saved' && <Status variant="success">{t('saved')}</Status>
            )}
          </output>
        </div>
      </form>
    </SettingsPage>
  );
}
