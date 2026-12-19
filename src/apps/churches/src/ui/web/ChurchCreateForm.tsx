'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type { ChurchActions } from '../../contracts';
import { ChurchCreateValidation } from '../../validations/ChurchCreateValidation';

export const ChurchCreateForm = (props: { actions: ChurchActions }) => {
  const t = useTranslations('Churches');
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    resolver: zodResolver(ChurchCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = form.handleSubmit(async (formData) => {
    setError(null);

    try {
      await props.actions.createChurch(formData);
      // Keep the field refs: the React Compiler caches this form's JSX, so a
      // plain reset would drop them and later edits would never reach the form.
      form.reset(undefined, { keepFieldsRef: true });
    } catch {
      setError(t('generic_error'));
    }
  });

  return (
    <section>
      <h2 className="text-heading-2 text-heading">{t('create_heading')}</h2>
      <form
        className="mt-5 grid max-w-sm gap-4"
        data-unsaved={form.formState.isDirty || undefined}
        noValidate
        onSubmit={handleCreate}
      >
        <Field
          id="church-name"
          label={t('name_label')}
          error={form.formState.errors.name && t('error_name_required')}
        >
          <Input required {...form.register('name')} />
        </Field>
        <Field
          id="church-slug"
          label={t('slug_label')}
          error={form.formState.errors.slug && t('error_slug_invalid')}
        >
          <Input required {...form.register('slug')} />
        </Field>
        {error && <Alert variant="destructive">{error}</Alert>}
        <Button type="submit" className="justify-self-start" loading={form.formState.isSubmitting}>
          {t('create_button')}
        </Button>
      </form>
    </section>
  );
};
