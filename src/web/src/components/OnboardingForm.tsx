'use client';

import { ChurchCreateValidation } from '@sundae/app-churches/validations';
import { OrganizationCreateValidation } from '@sundae/app-organizations/validations';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { ArrowRightIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, useTransition } from 'react';
import { authClient, selectJoinedOrganization } from '@/libs/AuthClient';
import { createChurchAction } from '@/libs/ChurchActions';
import { workspaceRoot } from '@/libs/DashboardPaths';
import { Link, useRouter } from '@/libs/I18nNavigation';
import { createOrganizationAction } from '@/libs/OrganizationActions';

export function OnboardingForm(props: {
  organization?: { id: string; name: string; slug: string };
}) {
  const t = useTranslations('OnboardingPage');
  const locale = useLocale();
  const router = useRouter();
  // The dashboard this redirects to reads the client's own organization list,
  // which a server action never updates on its own.
  const { refetch: refetchOrganizations } = authClient.useListOrganizations();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(props.organization?.name ?? '');
  const [error, setError] = useState<{ name?: string; form?: string }>({});
  const nameInput = useRef<HTMLInputElement>(null);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const schema = props.organization ? ChurchCreateValidation : OrganizationCreateValidation;
    const input = schema.safeParse({ name: name.trim() });
    if (!input.success) {
      setError({ name: t('name_required') });
      nameInput.current?.focus();
      return;
    }
    setError({});
    startTransition(async () => {
      try {
        if (props.organization) {
          await createChurchAction(
            { organizationId: props.organization.id, locale, onboarding: true },
            input.data,
          );
          return;
        }
        const result = await createOrganizationAction(input.data);
        if (!result.id) {
          setError({ form: t('create_error') });
          return;
        }
        await selectJoinedOrganization(result.id);
        await refetchOrganizations();
        router.push(`/onboarding?organizationId=${result.id}`);
      } catch {
        setError({ form: t('create_error') });
      }
    });
  }

  return (
    <form className="grid grid-cols-1 gap-3" noValidate onSubmit={submit}>
      <Field
        label={props.organization ? t('church_name') : t('organization_name')}
        error={error.name}
      >
        <Input
          ref={nameInput}
          required
          autoComplete={props.organization ? 'off' : 'organization'}
          value={name}
          readOnly={pending}
          onChange={(event) => {
            setName(event.target.value);
            setError({});
          }}
        />
      </Field>
      {error.form && <Alert variant="destructive">{error.form}</Alert>}
      <div className="grid gap-2">
        <Button type="submit" loading={pending}>
          {props.organization ? t('create_church') : t('create_organization')}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
        {props.organization && (
          <Button asChild variant="ghost">
            <Link
              href={workspaceRoot(props.organization.slug)}
              replace
              prefetch={false}
              aria-disabled={pending}
              onClick={(event) => {
                if (pending) {
                  event.preventDefault();
                }
              }}
            >
              {t('skip')}
            </Link>
          </Button>
        )}
      </div>
    </form>
  );
}
