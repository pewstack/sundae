'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { UserAvatar } from '@sundae/app-users/ui/web';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@sundae/design-system/components/item';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { WorkspaceColumns, WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { useAppNavigation } from '@sundae/libs/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type { ActiveOrganizationSummary, OrganizationActions, RoleSummary } from '../../contracts';
import { InviteMemberValidation } from '../../validations/InviteMemberValidation';
import { MemberRole } from './MemberRole';

function InviteMemberForm(props: { roles: RoleSummary[]; invite: OrganizationActions['invite'] }) {
  const t = useTranslations('Organization');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const inviteForm = useForm({
    resolver: zodResolver(InviteMemberValidation),
    defaultValues: { email: '', role: 'member' as const },
  });

  const handleInvite = inviteForm.handleSubmit(async (formData) => {
    setInviteError(null);
    setInviteSuccess(null);
    const { error } = await props.invite(formData);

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

    // Preserve the registered fields for subsequent invitations.
    inviteForm.reset(undefined, { keepFieldsRef: true });
    setInviteSuccess(t('invite_sent'));
  });

  const emailError = inviteForm.formState.errors.email;

  return (
    <section>
      <h2 className="text-heading-2 text-heading">{t('invite_heading')}</h2>
      <form
        className="mt-5 grid gap-4"
        data-unsaved={inviteForm.formState.isDirty || undefined}
        noValidate
        onSubmit={handleInvite}
      >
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
  );
}

export function OrganizationUsers(props: {
  organization: ActiveOrganizationSummary | null;
  organizationPath: string;
  roles: RoleSummary[];
  actions: Partial<Pick<OrganizationActions, 'invite' | 'removeMember'>>;
}) {
  const t = useTranslations('Organization');
  const { Link } = useAppNavigation();

  return (
    <div className="mb-8 wrap-anywhere">
      <WorkspacePageHeader heading={t('users')} />
      {props.organization ? (
        <WorkspaceColumns>
          <section>
            <h2 className="text-heading-2 text-heading">
              {t('members_heading', { organization: props.organization.name })}
            </h2>
            <ItemGroup className="mt-3">
              {props.organization.members.map((member) => (
                <Item key={member.id}>
                  <UserAvatar user={member.user} />
                  <ItemContent>
                    <ItemTitle>{member.user.name}</ItemTitle>
                    <ItemDescription>{member.user.email}</ItemDescription>
                  </ItemContent>
                  <MemberRole role={member.role} />
                  {props.actions.removeMember && member.role !== 'owner' && (
                    <Button
                      variant="destructive-ghost"
                      size="sm"
                      onClick={async () => {
                        await props.actions.removeMember?.(member.id);
                      }}
                    >
                      {t('remove_button')}
                      <span className="sr-only">{member.user.email}</span>
                    </Button>
                  )}
                </Item>
              ))}
            </ItemGroup>
          </section>
          {props.actions.invite && (
            <InviteMemberForm roles={props.roles} invite={props.actions.invite} />
          )}
        </WorkspaceColumns>
      ) : (
        <p className="mt-4 text-subtle-foreground">
          {t.rich('users_no_organization', {
            general: () => (
              <Link className="inline-link" href={props.organizationPath}>
                {t('general')}
              </Link>
            ),
          })}
        </p>
      )}
    </div>
  );
}
