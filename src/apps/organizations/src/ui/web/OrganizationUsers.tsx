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
  roles: RoleSummary[];
  invite: OrganizationActions['invite'];
  onLink: (link?: string) => void;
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
    const { error, delivery, link } = await props.invite(formData);
    props.onLink(link);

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
    if (delivery === 'failed') {
      setInviteError(t('invite_email_failed'));
      return;
    }
    setInviteSuccess(delivery === 'unconfigured' ? t('invite_manual') : t('invite_sent'));
  });

  const emailError = inviteForm.formState.errors.email;

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      data-unsaved={inviteForm.formState.isDirty || undefined}
      noValidate
      onSubmit={handleInvite}
    >
      <Field
        className="grow"
        label={t('invite_email_label')}
        error={
          emailError?.type === 'server' ? emailError.message : emailError && t('invite_email_error')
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
      <Button type="submit" loading={inviteForm.formState.isSubmitting}>
        {t('invite_button')}
      </Button>
      {inviteError && (
        <Alert className="basis-full" variant="destructive">
          {inviteError}
        </Alert>
      )}
      {inviteSuccess && (
        <Alert className="basis-full" variant="success">
          {inviteSuccess}
        </Alert>
      )}
    </form>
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
  const [manualLink, setManualLink] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const member = props.organization?.members.find((item) => item.id === selected);
  const [error, setError] = useState(false);
  return (
    <SettingsPage>
      {member && props.organization ? (
        <>
          <Button
            variant="link"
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
              <TabsTrigger value="invitations">{t('invitations')}</TabsTrigger>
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
            <TabsContent
              value="invitations"
              forceMount
              className="grid gap-4 data-[state=inactive]:hidden"
            >
              <InviteMemberForm
                roles={props.roles}
                invite={props.actions.invite}
                onLink={setManualLink}
              />
              {manualLink && (
                <div data-private="">
                  <Field label={t('invite_link')}>
                    <Input
                      readOnly
                      value={manualLink}
                      onFocus={(event) => {
                        event.currentTarget.select();
                      }}
                    />
                  </Field>
                </div>
              )}
              <ul className="divide-y divide-border">
                {props.organization.invitations.map((invite) => (
                  <li key={invite.id} className="flex flex-wrap items-center gap-2 py-1.5">
                    <span className="grow">{invite.email}</span>
                    <MemberRole role={invite.role} />
                    {invite.link && invite.link !== manualLink && (
                      <details className="basis-full" data-private="">
                        <summary className="cursor-pointer text-sm">{t('invite_link')}</summary>
                        <Input
                          aria-label={t('invite_link')}
                          readOnly
                          value={invite.link}
                          onFocus={(event) => {
                            event.currentTarget.select();
                          }}
                        />
                      </details>
                    )}
                    {props.actions.cancelInvitation && (
                      <Button
                        variant="destructive-ghost"
                        onClick={async () => {
                          setError(false);
                          try {
                            await props.actions.cancelInvitation?.(invite.id);
                            if (manualLink === invite.link) {
                              setManualLink(undefined);
                            }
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
