'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { CounterValidation } from '../validations/CounterValidation';

export const CounterForm = () => {
  const t = useTranslations('CounterForm');
  const form = useForm({
    resolver: zodResolver(CounterValidation),
    defaultValues: {
      increment: 1,
    },
  });
  const router = useRouter();

  const handleIncrement = form.handleSubmit(async (formData) => {
    const response = await fetch(`/api/counter`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(formData),
    });
    await response.json();

    router.refresh();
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
