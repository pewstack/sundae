'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { useAppNavigation } from '@sundae/libs/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type { AuthInvitation } from '../../contracts';
import { SignInValidation } from '../../validations/SignInValidation';
import { useUsersAuth } from '../AuthActions';
import { AuthField } from './AuthField';

/**
 * Signs a visitor in.
 * @param props Component props.
 * @param props.allowSignup Whether this visitor may create an account.
 * @param props.returnTo Dashboard link to open after authentication.
 * @param props.invitation The invitation the visitor arrived with, when there is one.
 * @returns The sign-in form, with a link to sign up when the visitor may create an account.
 */
export const SignInForm = (props: {
  allowSignup: boolean;
  invitation?: AuthInvitation;
  returnTo?: string;
}) => {
  const t = useTranslations('SignIn');
  const { Link, router } = useAppNavigation();
  const auth = useUsersAuth();
  const [formError, setFormError] = useState<string | null>(null);
  // An invitation names the account it belongs to, and only that account can
  // accept it.
  let signUpHref = '/sign-up';
  if (props.invitation) {
    signUpHref += `?invitation=${props.invitation.id}`;
  } else if (props.returnTo && props.returnTo !== '/') {
    signUpHref += `?returnTo=${encodeURIComponent(props.returnTo)}`;
  }
  const form = useForm({
    resolver: zodResolver(SignInValidation),
    defaultValues: {
      email: props.invitation?.email ?? '',
      password: '',
    },
  });

  const handleSignIn = form.handleSubmit(async (formData) => {
    setFormError(null);
    const { error } = await auth.signIn(formData);

    if (error) {
      setFormError(
        error.code === 'INVALID_EMAIL_OR_PASSWORD' ? t('invalid_credentials') : t('generic_error'),
      );
      return;
    }

    router.push(
      props.invitation ? `/accept-invitation/${props.invitation.id}` : (props.returnTo ?? '/'),
    );
    router.refresh();
  });

  return (
    <form className="grid gap-3" noValidate onSubmit={handleSignIn}>
      <h1 className="text-heading-1 text-heading">{t('heading')}</h1>
      {props.invitation && (
        <p className="text-body-md text-subtle-foreground">
          {t('invited_hint', { organization: props.invitation.organizationName })}
        </p>
      )}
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
      <div className="mt-1 grid gap-2">
        <Button type="submit" loading={form.formState.isSubmitting}>
          {t('submit_button')}
        </Button>
        {props.allowSignup && (
          <Button asChild variant="outline">
            <Link href={signUpHref}>{t('sign_up_button')}</Link>
          </Button>
        )}
      </div>
    </form>
  );
};
