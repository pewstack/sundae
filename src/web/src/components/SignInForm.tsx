'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { SignInValidation } from '@sundae/app-users/validations';
import { Alert } from '@sundae/ui-web/components/alert';
import { Button } from '@sundae/ui-web/components/button';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';
import { AuthField } from './AuthField';

export const SignInForm = () => {
  const t = useTranslations('SignIn');
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(SignInValidation),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const handleSignIn = form.handleSubmit(async (formData) => {
    setFormError(null);
    const { error } = await authClient.signIn.email(formData);

    if (error) {
      setFormError(
        error.code === 'INVALID_EMAIL_OR_PASSWORD' ? t('invalid_credentials') : t('generic_error'),
      );
      return;
    }

    router.push('/dashboard');
    router.refresh();
  });

  return (
    <form className="grid gap-5" noValidate onSubmit={handleSignIn}>
      <h1 className="text-heading-1 text-heading">{t('heading')}</h1>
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
        autoComplete="current-password"
        error={form.formState.errors.password && t('password_error')}
      />
      {formError && <Alert variant="destructive">{formError}</Alert>}
      <Button className="mt-1" type="submit" loading={form.formState.isSubmitting}>
        {t('submit_button')}
      </Button>
    </form>
  );
};
