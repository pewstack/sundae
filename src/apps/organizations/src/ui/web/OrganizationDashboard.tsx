'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { DialogClose, DialogFooter } from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Select, SelectOption } from '@sundae/design-system/components/select';
import { SettingsHeading, SettingsPage } from '@sundae/design-system/components/settings-page';
import { Spinner } from '@sundae/design-system/components/spinner';
import { Status } from '@sundae/design-system/components/status';
import { WorkspaceIllustration } from '@sundae/design-system/components/workspace';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import * as z from 'zod';
import type { OrganizationActions, OrganizationSummary } from '../../contracts';
import {
  OrganizationCreateValidation,
  OrganizationSlugValidation,
} from '../../validations/OrganizationCreateValidation';
import { OrganizationLogo, OrganizationMark } from './OrganizationLogo';

const settingsSchema = OrganizationCreateValidation.extend({
  slug: OrganizationSlugValidation,
  logo: z.string().nullable(),
  timeZone: z.string(),
  weekStart: z.string(),
});
const zones = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])];

export function CreateOrganization(props: {
  create: OrganizationActions['create'];
  illustration?: string;
}) {
  const t = useTranslations('Organization');
  const [failed, setFailed] = useState(false);
  const form = useForm({
    resolver: zodResolver(OrganizationCreateValidation),
    defaultValues: { name: '' },
  });
  const submit = form.handleSubmit(async (data) => {
    setFailed(false);
    const { error } = await props.create(data);
    setFailed(!!error);
  });
  const button = (
    <Button type="submit" className="justify-self-start" loading={form.formState.isSubmitting}>
      {t('create_button')}
    </Button>
  );
  return (
    <form
      className="grid max-w-lg grid-cols-1 gap-3"
      noValidate
      onSubmit={submit}
      data-unsaved={form.formState.isDirty || undefined}
    >
      {props.illustration && (
        <>
          <WorkspaceIllustration src={props.illustration} className="aspect-[256/94] rounded-lg" />
          <SettingsHeading title={t('create_heading')} />
          <p className="text-subtle-foreground">{t('create_description')}</p>
        </>
      )}
      <Field label={t('name_label')} error={form.formState.errors.name && t('name_error')}>
        <Input required autoComplete="organization" {...form.register('name')} />
      </Field>
      {failed && <Alert variant="destructive">{t('generic_error')}</Alert>}
      {props.illustration ? (
        button
      ) : (
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={form.formState.isSubmitting}>
              {t('cancel')}
            </Button>
          </DialogClose>
          {button}
        </DialogFooter>
      )}
    </form>
  );
}

/**
 * Which alert a refused save raises, once the slug field has had its say.
 * @param code - Error code the save came back with.
 * @returns The status the form shows.
 */
const settingsStatus = (code: string | undefined) =>
  code === 'LOGO_UNSUPPORTED' ? 'logo_unsupported' : 'error';

/**
 * What the slug field shows: a message the server sent back about this
 * particular slug, or the format rule the resolver caught.
 * @param options - Field state.
 * @param options.error - The field's error, if it has one.
 * @param options.format - Translated message for a slug that breaks the format rule.
 * @returns The message to show, or nothing when the field is fine.
 */
const slugMessage = (options: {
  error?: { type: string | number; message?: string };
  format: string;
}) => (options.error?.type === 'server' ? options.error.message : options.error && options.format);

export function OrganizationDashboard(props: {
  illustration: string;
  loading: boolean;
  organizations: OrganizationSummary[];
  activeOrganizationId: string | null;
  settings?: z.infer<typeof settingsSchema>;
  actions: Pick<OrganizationActions, 'create' | 'update'>;
}) {
  const t = useTranslations('Organization');
  const [processing, setProcessing] = useState(false);
  const timeZoneId = useId();
  const weekStartId = useId();
  const active = props.organizations.find((item) => item.id === props.activeOrganizationId);
  const [status, setStatus] = useState<'saved' | 'error' | 'logo_unsupported'>();
  const form = useForm({
    resolver: zodResolver(settingsSchema),
    values: props.settings,
  });
  const submit = form.handleSubmit(async (data) => {
    setStatus(undefined);
    const { error } = await props.actions.update(data);
    if (error?.code === 'ORGANIZATION_SLUG_RESERVED') {
      form.setError('slug', { type: 'server', message: t('slug_reserved') }, { shouldFocus: true });
      return;
    }
    if (error?.code === 'ORGANIZATION_SLUG_ALREADY_TAKEN') {
      form.setError('slug', { type: 'server', message: t('slug_taken') }, { shouldFocus: true });
      return;
    }
    if (error) {
      setStatus(settingsStatus(error.code));
      return;
    }
    form.reset(data, { keepFieldsRef: true });
    setStatus('saved');
  });
  const slugError = form.formState.errors.slug;
  const dirty = form.formState.isDirty;
  const busy = form.formState.isSubmitting || processing;
  if (props.loading && !props.organizations.length) {
    return (
      <SettingsPage>
        <Spinner />
      </SettingsPage>
    );
  }
  if (!props.organizations.length) {
    return (
      <SettingsPage>
        <CreateOrganization illustration={props.illustration} create={props.actions.create} />
      </SettingsPage>
    );
  }
  return (
    <SettingsPage>
      <SettingsHeading title={active ? t('general') : t('organizations_heading')} />
      {props.settings ? (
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
              <OrganizationLogo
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
          <Field label={t('edit_name')} error={form.formState.errors.name && t('name_error')}>
            <Input required autoComplete="organization" {...form.register('name')} />
          </Field>
          <Field
            label={t('slug_label')}
            error={slugMessage({ error: slugError, format: t('slug_error') })}
          >
            <Input readOnly {...form.register('slug')} />
          </Field>
          <fieldset className="grid min-w-0 grid-cols-1 gap-3 border-t border-border pt-3">
            <legend className="text-heading-3 text-heading">{t('regional')}</legend>
            <Field id={timeZoneId} label={t('time_zone')}>
              <Controller
                control={form.control}
                name="timeZone"
                render={({ field }) => (
                  <Select
                    id={timeZoneId}
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                    }}
                  >
                    {zones.map((zone) => (
                      <SelectOption key={zone} value={zone}>
                        {zone}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>
            <Field id={weekStartId} label={t('week_start')}>
              <Controller
                control={form.control}
                name="weekStart"
                render={({ field }) => (
                  <Select
                    id={weekStartId}
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                    }}
                  >
                    <SelectOption value="sunday">{t('sunday')}</SelectOption>
                    <SelectOption value="monday">{t('monday')}</SelectOption>
                  </Select>
                )}
              />
            </Field>
          </fieldset>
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
                  form.reset(props.settings, { keepFieldsRef: true });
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
      ) : null}
      {!props.settings && active && (
        <div className="flex items-center gap-3">
          <OrganizationMark logo={active.logo} />
          <div>
            <h2 className="text-heading-3 text-heading">{active.name}</h2>
            <p className="text-body-sm text-subtle-foreground">{t('read_only')}</p>
          </div>
        </div>
      )}
      {!active && <p className="text-subtle-foreground">{t('choose_organization')}</p>}
    </SettingsPage>
  );
}
