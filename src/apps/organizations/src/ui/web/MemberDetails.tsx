'use client';

import { UserAvatar } from '@sundae/app-users/ui/web';
import { Alert } from '@sundae/design-system/components/alert';
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogFooter,
} from '@sundae/design-system/components/alert-dialog';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
  DialogFooter,
} from '@sundae/design-system/components/dialog';
import { Label } from '@sundae/design-system/components/label';
import { RadioGroup, RadioGroupItem } from '@sundae/design-system/components/radio-group';
import { Status } from '@sundae/design-system/components/status';
import { Switch } from '@sundae/design-system/components/switch';
import { ChurchIcon, ShieldCheckIcon, UserRoundMinusIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  ActiveOrganizationSummary,
  OrganizationMemberSummary,
  OrganizationActions,
  RoleSummary,
} from '../../contracts';
import { administersOrganization, grantableOrganizationRoles } from '../../roles';
import { MemberRole, useRoleLabel } from './MemberRole';

function RoleHint(props: { role: string }) {
  const t = useTranslations('Organization');
  switch (props.role) {
    case 'admin': {
      return t('role_admin_hint');
    }
    case 'owner': {
      return t('role_owner_hint');
    }
    case 'member': {
      return t('role_default_hint');
    }
    default: {
      return t('custom_role_hint');
    }
  }
}

function ChangeRole(props: {
  member: OrganizationMemberSummary;
  roles: RoleSummary[];
  change: OrganizationActions['changeRole'];
}) {
  const t = useTranslations('Organization');
  const label = useRoleLabel();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState(props.member.role);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const roles = [
    ...grantableOrganizationRoles,
    ...props.roles.filter((item) => item.name !== 'member').map((item) => item.name),
  ];
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setRole(props.member.role);
        setError(false);
        setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">{t('change_role')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('change_role')}</DialogTitle>
          <DialogDescription>{props.member.user.name}</DialogDescription>
        </DialogHeader>
        <RadioGroup
          aria-label={t('invite_role_label')}
          value={role}
          onValueChange={setRole}
          disabled={saving}
          className="gap-2"
        >
          {roles.map((item) => (
            <Label
              key={item}
              className="cursor-pointer gap-2 rounded-md border border-border p-2 has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem value={item} aria-label={label(item)} />
              <span>
                {label(item)}
                <span className="mt-1 block text-caption font-normal text-subtle-foreground">
                  <RoleHint role={item} />
                </span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {error && <Alert variant="destructive">{t('generic_error')}</Alert>}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={saving}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button
            disabled={role === props.member.role}
            loading={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await props.change({ memberId: props.member.id, role });
                setOpen(false);
              } catch {
                setError(true);
              }
              setSaving(false);
            }}
          >
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChurchAssignments(props: {
  member: OrganizationMemberSummary;
  churches: { id: string; name: string }[];
  assign?: OrganizationActions['assignChurch'];
}) {
  const t = useTranslations('Organization');
  const [pending, setPending] = useState<string>();
  const [state, setState] = useState<'saved' | 'error'>();
  const inherited = administersOrganization(props.member.role);
  const joined = new Set(props.member.churches?.map((item) => item.id));
  const churches = inherited || props.assign ? props.churches : (props.member.churches ?? []);
  return (
    <section className="border-t border-border pt-3">
      <h2 className="flex items-center gap-2 text-heading-3 text-heading">
        {t('churches')}
        <Badge variant="secondary">{inherited ? churches.length : joined.size}</Badge>
      </h2>
      {inherited ? (
        <p className="mt-1 text-body-sm text-subtle-foreground">{t('churches_inherited')}</p>
      ) : (
        props.assign &&
        churches.length > 0 && (
          <p className="mt-1 text-body-sm text-subtle-foreground">{t('churches_immediate')}</p>
        )
      )}
      {churches.length ? (
        <ul className="mt-2 divide-y divide-border">
          {churches.map((church) => (
            <li key={church.id} className="flex items-center gap-2.5 py-1.5">
              <ChurchIcon
                aria-hidden="true"
                className="size-8 shrink-0 rounded-md bg-accent p-1.5 text-primary"
              />
              <span className="min-w-0 flex-1 text-heading-4">{church.name}</span>
              {props.assign && !inherited && (
                <Switch
                  aria-label={church.name}
                  checked={joined.has(church.id)}
                  disabled={!!pending}
                  aria-busy={pending === church.id}
                  onCheckedChange={async (assigned) => {
                    setState(undefined);
                    setPending(church.id);
                    try {
                      await props.assign?.({
                        memberId: props.member.id,
                        churchId: church.id,
                        assigned,
                      });
                      setState('saved');
                    } catch {
                      setState('error');
                    }
                    setPending(undefined);
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-body-sm text-subtle-foreground">{t('no_churches')}</p>
      )}
      {state === 'error' && <Alert variant="destructive">{t('generic_error')}</Alert>}
      {state === 'saved' && (
        <output>
          <Status variant="success">{t('saved')}</Status>
        </output>
      )}
    </section>
  );
}

function RemoveMember(props: {
  member: OrganizationMemberSummary;
  organization: string;
  remove: OrganizationActions['removeMember'];
}) {
  const t = useTranslations('Organization');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <AlertDialog
      onOpenChange={() => {
        setFailed(false);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="destructive-ghost" className="justify-self-start">
          <UserRoundMinusIcon aria-hidden="true" />
          {t('remove_button')}
          <span className="sr-only">{props.member.user.email}</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{t('confirm_remove', { name: props.member.user.name })}</AlertDialogTitle>
        <AlertDialogDescription>
          {t('remove_message', {
            email: props.member.user.email,
            organization: props.organization,
          })}
        </AlertDialogDescription>
        {failed && <Alert variant="destructive">{t('generic_error')}</Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline" disabled={pending}>
              {t('cancel')}
            </Button>
          </AlertDialogCancel>
          <Button
            variant="destructive"
            loading={pending}
            onClick={async () => {
              setPending(true);
              try {
                await props.remove(props.member.id);
              } catch {
                setFailed(true);
                setPending(false);
              }
            }}
          >
            {t('remove_confirm_button')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function MemberDetails(props: {
  member: OrganizationMemberSummary;
  organization: ActiveOrganizationSummary;
  roles: RoleSummary[];
  actions: Partial<Pick<OrganizationActions, 'changeRole' | 'assignChurch' | 'removeMember'>>;
}) {
  const t = useTranslations('Organization');
  const label = useRoleLabel();
  const format = useFormatter();
  const editable = props.member.role !== 'owner' && !props.member.isCurrentUser;
  return (
    <div className="grid grid-cols-1 @min-[660px]:grid-cols-[clamp(16rem,32%,24rem)_minmax(0,1fr)]">
      <div className="grid grid-cols-1 content-start justify-items-center gap-2 border-b border-border p-3 text-center @min-[660px]:border-e @min-[660px]:border-b-0">
        <UserAvatar user={props.member.user} className="size-16 [&>span]:text-heading-3" />
        <h1 className="text-heading-2 text-heading">{props.member.user.name}</h1>
        <p className="text-body-sm text-subtle-foreground">{props.member.user.email}</p>
        <MemberRole role={props.member.role} />
        <dl className="mt-3 w-full border-t border-border pt-3 text-start text-body-sm">
          <dt className="text-subtle-foreground">{t('added')}</dt>
          <dd>
            {format.dateTime(props.member.createdAt, { dateStyle: 'medium', timeZone: 'UTC' })}
          </dd>
        </dl>
      </div>
      <div className="grid grid-cols-1 content-start gap-4 p-3 @min-[660px]:p-4">
        <section>
          <h2 className="text-heading-3 text-heading">{t('invite_role_label')}</h2>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 basis-44 items-start gap-3">
              <ShieldCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <h3 className="text-heading-4">{label(props.member.role)}</h3>
                <p className="mt-1 text-body-sm text-subtle-foreground">
                  <RoleHint role={props.member.role} />
                </p>
              </div>
            </div>
            {editable && props.actions.changeRole && (
              <ChangeRole
                member={props.member}
                roles={props.roles}
                change={props.actions.changeRole}
              />
            )}
          </div>
        </section>
        {props.organization.churches && (
          <ChurchAssignments
            key={props.member.role}
            member={props.member}
            churches={props.organization.churches}
            assign={props.actions.assignChurch}
          />
        )}
        {editable && props.actions.removeMember && (
          <div className="border-t border-border pt-3">
            <RemoveMember
              member={props.member}
              organization={props.organization.name}
              remove={props.actions.removeMember}
            />
          </div>
        )}
      </div>
    </div>
  );
}
