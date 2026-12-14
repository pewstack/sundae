'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';
import { SignUpValidation } from '@/validations/SignUpValidation';

export const SignUpForm = () => {
  const t = useTranslations('SignUp');
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(SignUpValidation),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  const handleSignUp = form.handleSubmit(async (formData) => {
    setFormError(null);
    const { error } = await authClient.signUp.email(formData);

    if (error) {
      setFormError(error.message ?? t('generic_error'));
      return;
    }

    router.push('/dashboard');
    router.refresh();
  });

  return (
    <form className="w-full max-w-sm" onSubmit={handleSignUp}>
      <div>
        <label className="text-sm font-bold text-gray-700" htmlFor="name">
          {t('name_label')}
          <input
            id="name"
            type="text"
            className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
            {...form.register('name')}
          />
        </label>
      </div>

      <div className="mt-3">
        <label className="text-sm font-bold text-gray-700" htmlFor="email">
          {t('email_label')}
          <input
            id="email"
            type="email"
            className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
            {...form.register('email')}
          />
        </label>
      </div>

      <div className="mt-3">
        <label className="text-sm font-bold text-gray-700" htmlFor="password">
          {t('password_label')}
          <input
            id="password"
            type="password"
            className="mt-1 block w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 text-sm/tight text-gray-700 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden"
            {...form.register('password')}
          />
        </label>
      </div>

      {formError && <div className="my-2 text-xs text-red-500 italic">{formError}</div>}

      <div className="mt-4">
        <button
          className="rounded-sm bg-blue-500 px-5 py-1 font-bold text-white hover:bg-blue-600 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden disabled:pointer-events-none disabled:opacity-50"
          type="submit"
          disabled={form.formState.isSubmitting}
        >
          {t('submit_button')}
        </button>
      </div>
    </form>
  );
};
