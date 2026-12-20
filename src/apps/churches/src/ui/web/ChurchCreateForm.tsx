'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { DialogClose, DialogFooter } from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type { ChurchActions } from '../../contracts';
import { ChurchCreateValidation } from '../../validations/ChurchCreateValidation';

export const ChurchCreateForm = (props: {
  createChurch: ChurchActions['createChurch'];
  onCreated: () => void;
}) => {
  const t = useTranslations('Churches');
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    resolver: zodResolver(ChurchCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = form.handleSubmit(async (formData) => {
    setError(null);

    try {
      await props.createChurch(formData);
      props.onCreated();
    } catch {
      setError(t('generic_error'));
    }
  });

  return (
    <form
      className="grid grid-cols-1 gap-5"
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
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline" disabled={form.formState.isSubmitting}>
            {t('cancel')}
          </Button>
        </DialogClose>
        <Button type="submit" loading={form.formState.isSubmitting}>
          {t('create_button')}
        </Button>
      </DialogFooter>
    </form>
  );
};
