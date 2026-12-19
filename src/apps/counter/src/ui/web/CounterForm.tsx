'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type { CounterActions } from '../../contracts';
import { CounterValidation } from '../../validations/CounterValidation';

export const CounterForm = (props: { actions: CounterActions }) => {
  const t = useTranslations('CounterForm');
  const form = useForm({
    resolver: zodResolver(CounterValidation),
    defaultValues: {
      increment: 1,
    },
  });

  const handleIncrement = form.handleSubmit(async (formData) => {
    await props.actions.increment(formData);
  });

  return (
    <form noValidate onSubmit={handleIncrement}>
      <p>{t('presentation')}</p>
      <Field
        id="increment"
        label={t('label_increment')}
        error={form.formState.errors.increment && t('error_increment_range')}
      >
        <Input
          type="number"
          required
          className="w-32"
          {...form.register('increment', { valueAsNumber: true })}
        />
      </Field>
      <Button className="mt-2" type="submit" loading={form.formState.isSubmitting}>
        {t('button_increment')}
      </Button>
    </form>
  );
};
