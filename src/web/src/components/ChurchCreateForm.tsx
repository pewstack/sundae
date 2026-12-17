'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChurchCreateValidation } from '@sundae/core/validations';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { createChurchAction } from '@/libs/ChurchActions';

export const ChurchCreateForm = () => {
  const t = useTranslations('Churches');
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    resolver: zodResolver(ChurchCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = form.handleSubmit(async (formData) => {
    setError(null);

    try {
      await createChurchAction(formData);
      // Keep the field refs: the React Compiler caches this form's JSX, so a
      // plain reset would drop them and later edits would never reach the form.
      form.reset(undefined, { keepFieldsRef: true });
    } catch {
      setError(t('generic_error'));
    }
  });

  return (
    <section>
      <h2 className="text-lg font-bold text-gray-700">{t('create_heading')}</h2>
      <form className="mt-2 flex max-w-sm flex-col gap-3" onSubmit={handleCreate}>
        <label className="text-sm font-bold text-gray-700" htmlFor="church-name">
          {t('name_label')}
          <input
            id="church-name"
            type="text"
            className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
            {...form.register('name')}
          />
        </label>
        <label className="text-sm font-bold text-gray-700" htmlFor="church-slug">
          {t('slug_label')}
          <input
            id="church-slug"
            type="text"
            className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
            {...form.register('slug')}
          />
        </label>
        {error && <div className="text-xs text-red-500 italic">{error}</div>}
        <button
          type="submit"
          className="self-start rounded-sm bg-blue-500 px-5 py-1 font-bold text-white hover:bg-blue-600 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden disabled:pointer-events-none disabled:opacity-50"
          disabled={form.formState.isSubmitting}
        >
          {t('create_button')}
        </button>
      </form>
    </section>
  );
};
