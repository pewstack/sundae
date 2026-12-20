import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Role } from './members';
import { invitableRoles } from './members';
import { RoleBadge } from './UserDetailsControls';

export function Invitations() {
  const t = useTranslations('Organization');
  const common = useTranslations('Stories');
  const details = useTranslations('UserDetails');
  const [invitations, setInvitations] = useState<{ email: string; role: Role }[]>([
    { email: 'alex@example.org', role: 'member' },
    { email: 'sam@example.org', role: 'director' },
  ]);

  function invite(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = fields.get('email');
    const role = invitableRoles.find((item) => item === fields.get('role'));
    if (typeof email === 'string' && role) {
      setInvitations([{ email, role }, ...invitations.filter((item) => item.email !== email)]);
      event.currentTarget.reset();
    }
  }

  return (
    <div className="grid gap-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={invite}>
        <Field label={t('invite_email_label')} className="grow">
          <Input name="email" type="email" required />
        </Field>
        <Field label={t('invite_role_label')}>
          <NativeSelect name="role" defaultValue="member">
            {invitableRoles.map((role) => (
              <NativeSelectOption key={role} value={role}>
                {details(role)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit">{t('invite_button')}</Button>
        <p className="basis-full text-caption text-subtle-foreground">{common('preview_email')}</p>
      </form>
      <ul className="divide-y divide-border">
        {invitations.map(({ email, role }) => (
          <li key={email} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="grow wrap-anywhere">{email}</span>
            <RoleBadge role={role} />
            <Button
              variant="destructive-ghost"
              onClick={() => {
                setInvitations(invitations.filter((item) => item.email !== email));
              }}
            >
              {t('cancel_invite')}
              <span className="sr-only">{email}</span>
            </Button>
          </li>
        ))}
        {!invitations.length && <li>{t('no_invitations')}</li>}
      </ul>
    </div>
  );
}
