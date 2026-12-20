'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { SettingsHeading, SettingsPage } from '@sundae/design-system/components/settings-page';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@sundae/design-system/components/tabs';
import { useAppNavigation } from '@sundae/libs/navigation';
import { ArrowLeftIcon, MailIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'use-intl';
import type { ActiveOrganizationSummary, OrganizationActions, RoleSummary } from '../../contracts';
import { InviteMemberValidation } from '../../validations/InviteMemberValidation';
import { MemberDetails } from './MemberDetails';
import { MemberRole } from './MemberRole';
import { MemberTable } from './MemberTable';

function InviteMemberForm(props: {
  organization: string;
  roles: RoleSummary[];
  invite: OrganizationActions['invite'];
}) {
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
    <div className="grid max-w-lg grid-cols-1 gap-5">
      <p className="text-subtle-foreground">
        {t('add_member_description', { organization: props.organization })}
      </p>
      <form
        className="grid grid-cols-1 gap-5"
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
    </div>
  );
}

export function OrganizationUsers(props: {
  organization: ActiveOrganizationSummary | null;
  organizationPath: string;
  roles: RoleSummary[];
  actions: Partial<
    Pick<
      OrganizationActions,
      'invite' | 'removeMember' | 'cancelInvitation' | 'assignChurch' | 'changeRole'
    >
  >;
}) {
  const t = useTranslations('Organization');
  const { Link } = useAppNavigation();

  const selectedRow = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<string>();
  const member = props.organization?.members.find((item) => item.id === selected);
  const [error, setError] = useState(false);
  return (
    <SettingsPage>
      {member && props.organization ? (
        <>
          <Button
            variant="link"
            className="justify-self-start"
            onClick={() => {
              setSelected(undefined);
              setError(false);
              requestAnimationFrame(() => {
                selectedRow.current?.focus();
              });
            }}
          >
            <ArrowLeftIcon aria-hidden="true" />
            {t('back_to_users')}
          </Button>
          <MemberDetails
            key={member.id}
            member={member}
            organization={props.organization}
            roles={props.roles}
            actions={props.actions}
          />
        </>
      ) : (
        <SettingsHeading title={t('users')} />
      )}
      {error && <Alert variant="destructive">{t('generic_error')}</Alert>}
      {props.organization ? (
        <Tabs hidden={!!member} defaultValue="users">
          <TabsList aria-label={t('users')}>
            <TabsTrigger value="users">{t('all_users')}</TabsTrigger>
            {props.actions.invite && (
              <>
                <TabsTrigger value="add-member">{t('add_member')}</TabsTrigger>
                <TabsTrigger value="invitations">{t('invitations')}</TabsTrigger>
              </>
            )}
          </TabsList>
          <TabsContent forceMount value="users" className="data-[state=inactive]:hidden">
            <h2 className="sr-only">
              {t('members_heading', { organization: props.organization.name })}
            </h2>
            <MemberTable
              members={props.organization.members}
              churches={props.organization.churches}
              onSelect={(id, button) => {
                selectedRow.current = button;
                setSelected(id);
              }}
            />
          </TabsContent>
          {props.actions.invite && (
            <TabsContent forceMount value="add-member" className="data-[state=inactive]:hidden">
              <InviteMemberForm
                organization={props.organization.name}
                roles={props.roles}
                invite={props.actions.invite}
              />
            </TabsContent>
          )}
          {props.actions.invite && (
            <TabsContent value="invitations">
              <ul className="divide-y divide-border">
                {props.organization.invitations.map((invite) => (
                  <li key={invite.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="grow">{invite.email}</span>
                    <MemberRole role={invite.role} />
                    {props.actions.cancelInvitation && (
                      <Button
                        variant="destructive-ghost"
                        onClick={async () => {
                          setError(false);
                          try {
                            await props.actions.cancelInvitation?.(invite.id);
                          } catch {
                            setError(true);
                          }
                        }}
                      >
                        {t('cancel_invite')}
                        <span className="sr-only">{invite.email}</span>
                      </Button>
                    )}
                  </li>
                ))}
                {!props.organization.invitations.length && (
                  <li>
                    <Empty>
                      <MailIcon aria-hidden="true" />
                      <EmptyTitle>{t('no_invitations')}</EmptyTitle>
                    </Empty>
                  </li>
                )}
              </ul>
            </TabsContent>
          )}
        </Tabs>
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
    </SettingsPage>
  );
}
