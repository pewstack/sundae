'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  InviteMemberValidation,
  OrganizationCreateValidation,
} from '@sundae/app-organizations/validations';
import { Alert } from '@sundae/ui-web/components/alert';
import { Button } from '@sundae/ui-web/components/button';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { Item, ItemGroup, ItemTitle } from '@sundae/ui-web/components/item';
import { NativeSelect, NativeSelectOption } from '@sundae/ui-web/components/native-select';
import { Status } from '@sundae/ui-web/components/status';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { authClient } from '@/libs/AuthClient';
import { MemberRole } from './MemberRole';

export const OrganizationDashboard = () => {
  const t = useTranslations('Organization');
  const { data: organizations, refetch: refetchOrganizations } = authClient.useListOrganizations();
  const { data: activeOrganization, refetch: refetchActiveOrganization } =
    authClient.useActiveOrganization();
  const [createError, setCreateError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const createForm = useForm({
    resolver: zodResolver(OrganizationCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = createForm.handleSubmit(async (formData) => {
    setCreateError(null);
    const { error } = await authClient.organization.create(formData);

    if (error?.code === 'ORGANIZATION_ALREADY_EXISTS') {
      createForm.setError(
        'slug',
        { type: 'server', message: t('slug_taken') },
        { shouldFocus: true },
      );
      return;
    }
    if (error) {
      setCreateError(t('generic_error'));
      return;
    }

    // Keep the field refs: the React Compiler caches this form's JSX, so a
    // plain reset would drop them and later edits would never reach the form.
    createForm.reset(undefined, { keepFieldsRef: true });
    await Promise.all([refetchOrganizations(), refetchActiveOrganization()]);
  });

  const inviteForm = useForm({
    resolver: zodResolver(InviteMemberValidation),
    defaultValues: { email: '', role: 'member' as const },
  });

  const handleInvite = inviteForm.handleSubmit(async (formData) => {
    setInviteError(null);
    setInviteSuccess(null);
    const { error } = await authClient.organization.inviteMember(formData);

    if (error?.code === 'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION') {
      inviteForm.setError(
        'email',
        { type: 'server', message: t('already_member') },
        { shouldFocus: true },
      );
      return;
    }
    if (error?.code === 'USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION') {
      inviteForm.setError(
        'email',
        { type: 'server', message: t('already_invited') },
        { shouldFocus: true },
      );
      return;
    }
    if (error) {
      setInviteError(t('generic_error'));
      return;
    }

    // Keep the field refs, as above.
    inviteForm.reset(undefined, { keepFieldsRef: true });
    setInviteSuccess(t('invite_sent'));
    await refetchActiveOrganization();
  });

  const handleSetActive = async (organizationId: string) => {
    await authClient.organization.setActive({ organizationId });
    await refetchActiveOrganization();
  };

  const handleRemoveMember = async (memberIdOrEmail: string) => {
    await authClient.organization.removeMember({ memberIdOrEmail });
    await refetchActiveOrganization();
  };

  const slugError = createForm.formState.errors.slug;
  const emailError = inviteForm.formState.errors.email;

  return (
    <div className="my-8 grid gap-8 wrap-anywhere">
      <section>
        <h1 className="text-heading-1 text-heading">{t('organizations_heading')}</h1>
        <ItemGroup className="mt-4">
          {organizations?.map((organization) => (
            <Item key={organization.id}>
              <ItemTitle>{organization.name}</ItemTitle>
              {activeOrganization?.id === organization.id ? (
                <Status variant="success">{t('active_badge')}</Status>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await handleSetActive(organization.id);
                  }}
                >
                  {t('set_active_button')}
                  <span className="sr-only">{organization.name}</span>
                </Button>
              )}
            </Item>
          ))}
          {organizations?.length === 0 && (
            <Item className="text-subtle-foreground">{t('no_organizations')}</Item>
          )}
        </ItemGroup>
      </section>
      <div className="grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="text-heading-2 text-heading">{t('create_heading')}</h2>
          <form className="mt-5 grid gap-4" noValidate onSubmit={handleCreate}>
            <Field
              label={t('name_label')}
              error={createForm.formState.errors.name && t('name_error')}
            >
              <Input required autoComplete="organization" {...createForm.register('name')} />
            </Field>
            <Field
              label={t('slug_label')}
              error={
                slugError?.type === 'server' ? slugError.message : slugError && t('slug_error')
              }
            >
              <Input required {...createForm.register('slug')} />
            </Field>
            {createError && <Alert variant="destructive">{createError}</Alert>}
            <Button
              type="submit"
              className="justify-self-start"
              loading={createForm.formState.isSubmitting}
            >
              {t('create_button')}
            </Button>
          </form>
        </section>
        {activeOrganization && (
          <section>
            <h2 className="text-heading-2 text-heading">
              {t('members_heading', { organization: activeOrganization.name })}
            </h2>
            <ItemGroup className="mt-3">
              {activeOrganization.members.map((member) => (
                <Item key={member.id}>
                  <ItemTitle>{member.user.email}</ItemTitle>
                  <MemberRole role={member.role} />
                  {member.role !== 'owner' && (
                    <Button
                      variant="destructive-ghost"
                      size="sm"
                      onClick={async () => {
                        await handleRemoveMember(member.id);
                      }}
                    >
                      {t('remove_button')}
                      <span className="sr-only">{member.user.email}</span>
                    </Button>
                  )}
                </Item>
              ))}
            </ItemGroup>
            <form className="mt-5 grid gap-4" noValidate onSubmit={handleInvite}>
              <Field
                label={t('invite_email_label')}
                error={
                  emailError?.type === 'server'
                    ? emailError.message
                    : emailError && t('invite_email_error')
                }
              >
                <Input required type="email" {...inviteForm.register('email')} />
              </Field>
              <Field label={t('invite_role_label')}>
                <NativeSelect {...inviteForm.register('role')}>
                  <NativeSelectOption value="member">{t('role_member')}</NativeSelectOption>
                  <NativeSelectOption value="admin">{t('role_admin')}</NativeSelectOption>
                </NativeSelect>
              </Field>
              {inviteError && <Alert variant="destructive">{inviteError}</Alert>}
              {inviteSuccess && <Alert variant="success">{inviteSuccess}</Alert>}
              <Button
                type="submit"
                className="justify-self-start"
                loading={inviteForm.formState.isSubmitting}
              >
                {t('invite_button')}
              </Button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
};
