'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { useAppNavigation } from '@sundae/design-system/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { SignUpValidation } from '../validations/SignUpValidation';
import { useUsersAuth } from './AuthActions';
import { AuthField } from './AuthField';

export const SignUpForm = () => {
  const t = useTranslations('SignUp');
  const { router } = useAppNavigation();
  const auth = useUsersAuth();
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
    const { error } = await auth.signUp(formData);

    if (error) {
      setFormError(
        error.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'
          ? t('email_taken')
          : t('generic_error'),
      );
      return;
    }

    router.push('/dashboard');
    router.refresh();
  });

  return (
    <form className="grid gap-5" noValidate onSubmit={handleSignUp}>
      <h1 className="text-heading-1 text-heading">{t('heading')}</h1>
      <AuthField
        registration={form.register('name')}
        label={t('name_label')}
        type="text"
        autoComplete="name"
        error={form.formState.errors.name && t('name_error')}
      />
      <AuthField
        registration={form.register('email')}
        label={t('email_label')}
        type="email"
        autoComplete="email"
        error={form.formState.errors.email && t('email_error')}
      />
      <AuthField
        registration={form.register('password')}
        label={t('password_label')}
        type="password"
        autoComplete="new-password"
        error={form.formState.errors.password && t('password_error')}
      />
      {formError && <Alert variant="destructive">{formError}</Alert>}
      <Button className="mt-1" type="submit" loading={form.formState.isSubmitting}>
        {t('submit_button')}
      </Button>
    </form>
  );
};
