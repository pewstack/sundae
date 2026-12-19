'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Item, ItemGroup, ItemTitle } from '@sundae/design-system/components/item';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Status } from '@sundae/design-system/components/status';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type {
  ActiveOrganizationSummary,
  OrganizationActions,
  OrganizationSummary,
  RoleActions,
  RoleResource,
  RoleSummary,
} from '../../contracts';
import { InviteMemberValidation } from '../../validations/InviteMemberValidation';
import { OrganizationCreateValidation } from '../../validations/OrganizationCreateValidation';
import { MemberRole } from './MemberRole';
import { RoleEditor } from './RoleEditor';

export const OrganizationDashboard = (props: {
  organizations: OrganizationSummary[];
  activeOrganization: ActiveOrganizationSummary | null;
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  actions: OrganizationActions;
  roleActions: RoleActions;
}) => {
  const t = useTranslations('Organization');
  const [createError, setCreateError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const createForm = useForm({
    resolver: zodResolver(OrganizationCreateValidation),
    defaultValues: { name: '', slug: '' },
  });

  const handleCreate = createForm.handleSubmit(async (formData) => {
    setCreateError(null);
    const { error } = await props.actions.create(formData);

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
  });

  const inviteForm = useForm({
    resolver: zodResolver(InviteMemberValidation),
    defaultValues: { email: '', role: 'member' as const },
  });

  const handleInvite = inviteForm.handleSubmit(async (formData) => {
    setInviteError(null);
    setInviteSuccess(null);
    const { error } = await props.actions.invite(formData);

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
  });

  const slugError = createForm.formState.errors.slug;
  const emailError = inviteForm.formState.errors.email;

  return (
    <div className="my-8 grid gap-8 wrap-anywhere">
      <section>
        <h1 className="text-heading-1 text-heading">{t('organizations_heading')}</h1>
        <ItemGroup className="mt-4">
          {props.organizations.map((organization) => (
            <Item key={organization.id}>
              <ItemTitle>{organization.name}</ItemTitle>
              {props.activeOrganization?.id === organization.id ? (
                <Status variant="success">{t('active_badge')}</Status>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await props.actions.setActive(organization.id);
                  }}
                >
                  {t('set_active_button')}
                  <span className="sr-only">{organization.name}</span>
                </Button>
              )}
            </Item>
          ))}
          {props.organizations.length === 0 && (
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
        {props.activeOrganization && (
          <section>
            <h2 className="text-heading-2 text-heading">
              {t('members_heading', { organization: props.activeOrganization.name })}
            </h2>
            <ItemGroup className="mt-3">
              {props.activeOrganization.members.map((member) => (
                <Item key={member.id}>
                  <ItemTitle>{member.user.email}</ItemTitle>
                  <MemberRole role={member.role} />
                  {member.role !== 'owner' && (
                    <Button
                      variant="destructive-ghost"
                      size="sm"
                      onClick={async () => {
                        await props.actions.removeMember(member.id);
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
                  {props.roles
                    .filter((role) => role.name !== 'member')
                    .map((role) => (
                      <NativeSelectOption key={role.name} value={role.name}>
                        {role.name}
                      </NativeSelectOption>
                    ))}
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
      {props.activeOrganization && (
        <RoleEditor roles={props.roles} resources={props.resources} actions={props.roleActions} />
      )}
    </div>
  );
};
