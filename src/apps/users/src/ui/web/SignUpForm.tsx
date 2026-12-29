'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { useAppNavigation } from '@sundae/libs/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type { AuthInvitation } from '../../contracts';
import { SignUpValidation } from '../../validations/SignUpValidation';
import { useUsersAuth } from '../AuthActions';
import { AuthField } from './AuthField';

/**
 * Creates an account.
 * @param props - Component props.
 * @param props.returnTo - Dashboard link to open after authentication.
 * @param props.invitation - The invitation this account answers, when the visitor arrived from one.
 * @returns The sign-up form, bound to the invited address when there is an invitation.
 */
export const SignUpForm = (props: { invitation?: AuthInvitation; returnTo?: string }) => {
  const t = useTranslations('SignUp');
  const { router } = useAppNavigation();
  const auth = useUsersAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(SignUpValidation),
    defaultValues: {
      name: '',
      email: props.invitation?.email ?? '',
      password: '',
    },
  });

  const handleSignUp = form.handleSubmit(async (formData) => {
    setFormError(null);
    const { error } = await auth.signUp({ ...formData, invitationId: props.invitation?.id });

    if (error) {
      setFormError(
        error.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'
          ? t('email_taken')
          : t('generic_error'),
      );
      return;
    }

    router.push(
      props.invitation ? `/accept-invitation/${props.invitation.id}` : (props.returnTo ?? '/'),
    );
    router.refresh();
  });

  return (
    <form className="grid gap-3" noValidate onSubmit={handleSignUp}>
      <h1 className="text-heading-1 text-heading">{t('heading')}</h1>
      {props.invitation && (
        <p className="text-body-md text-subtle-foreground">
          {t('invited_hint', { organization: props.invitation.organizationName })}
        </p>
      )}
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
        readOnly={props.invitation !== undefined}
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
