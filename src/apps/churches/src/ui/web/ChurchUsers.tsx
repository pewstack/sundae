'use client';

import { MemberRole, useRoleLabel } from '@sundae/app-organizations/ui/web';
import { UserAvatar } from '@sundae/app-users/ui/web';
import { Alert } from '@sundae/design-system/components/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@sundae/design-system/components/alert-dialog';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { SearchField } from '@sundae/design-system/components/search-field';
import { SettingsHeading, SettingsPage } from '@sundae/design-system/components/settings-page';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { useAppNavigation } from '@sundae/libs/navigation';
import { ArrowLeftIcon, UserRoundMinusIcon, UserRoundPlusIcon, UsersRoundIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'use-intl';
import type {
  AssignableChurchMember,
  ChurchMemberActions,
  ChurchMemberSummary,
} from '../../contracts';

function AddMemberDialog(props: {
  candidates: AssignableChurchMember[];
  add: NonNullable<ChurchMemberActions['add']>;
}) {
  const t = useTranslations('Churches');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState(false);
  const search = query.trim().toLocaleLowerCase(locale);
  const results = props.candidates.filter((candidate) =>
    [candidate.user.name, candidate.user.email].some((value) =>
      value.toLocaleLowerCase(locale).includes(search),
    ),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setQuery('');
        setError(false);
        setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserRoundPlusIcon aria-hidden="true" />
          {t('add_member_button')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('add_member_button')}</DialogTitle>
        </DialogHeader>
        <SearchField label={t('search')} value={query} onChange={setQuery} />
        {error && <Alert variant="destructive">{t('generic_error')}</Alert>}
        {results.length ? (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto">
            {results.map((candidate) => (
              <li key={candidate.id} className="flex items-center gap-2.5 py-1.5">
                <UserAvatar user={candidate.user} />
                <span className="grid min-w-0 flex-1">
                  <span className="text-label wrap-anywhere">{candidate.user.name}</span>
                  <span className="text-caption wrap-anywhere text-muted-foreground">
                    {candidate.user.email}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  loading={pending === candidate.id}
                  disabled={!!pending}
                  onClick={async () => {
                    setError(false);
                    setPending(candidate.id);
                    try {
                      await props.add(candidate.id);
                      setOpen(false);
                    } catch {
                      setError(true);
                    }
                    setPending(undefined);
                  }}
                >
                  {t('add_member_button')}
                  <span className="sr-only">{candidate.user.email}</span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            <UsersRoundIcon aria-hidden="true" />
            <EmptyTitle>{t('no_candidates')}</EmptyTitle>
          </Empty>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RemoveMemberDialog(props: {
  member: ChurchMemberSummary;
  remove: NonNullable<ChurchMemberActions['remove']>;
}) {
  const t = useTranslations('Churches');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <AlertDialog
      onOpenChange={() => {
        setFailed(false);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="destructive-ghost" size="sm">
          <UserRoundMinusIcon aria-hidden="true" />
          <span className="sr-only">{props.member.user.email}</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>
          {t('confirm_remove_member', { name: props.member.user.name })}
        </AlertDialogTitle>
        <AlertDialogDescription>{t('remove_member_message')}</AlertDialogDescription>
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
            {t('remove_member_confirm_button')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function MemberRow(props: {
  member: ChurchMemberSummary;
  roles: string[];
  actions: ChurchMemberActions;
}) {
  const format = useFormatter();
  const label = useRoleLabel();
  const [role, setRole] = useState(props.member.role);
  const [saving, setSaving] = useState(false);
  const editable = !props.member.isCurrentUser;

  return (
    <TableRow>
      <TableCell>
        <span className="flex items-center gap-2.5">
          <UserAvatar user={props.member.user} />
          <span className="grid min-w-0">
            <span className="text-label wrap-anywhere">{props.member.user.name}</span>
            <span className="text-caption wrap-anywhere text-muted-foreground">
              {props.member.user.email}
            </span>
          </span>
        </span>
      </TableCell>
      <TableCell className="hidden @min-[600px]:table-cell">
        {props.actions.changeRole && editable ? (
          <NativeSelect
            aria-label={props.member.user.email}
            value={role}
            disabled={saving}
            onChange={async (event) => {
              const next = event.target.value;
              const previous = role;
              setRole(next);
              setSaving(true);
              try {
                await props.actions.changeRole?.({ memberId: props.member.id, role: next });
              } catch {
                setRole(previous);
              }
              setSaving(false);
            }}
          >
            <NativeSelectOption value="admin">{label('admin')}</NativeSelectOption>
            <NativeSelectOption value="member">{label('member')}</NativeSelectOption>
            {props.roles
              .filter((name) => name !== 'member')
              .map((name) => (
                <NativeSelectOption key={name} value={name}>
                  {name}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        ) : (
          <MemberRole role={role} />
        )}
      </TableCell>
      <TableCell className="hidden text-subtle-foreground @min-[780px]:table-cell">
        {format.dateTime(props.member.createdAt, { dateStyle: 'medium', timeZone: 'UTC' })}
      </TableCell>
      <TableCell className="w-10">
        {props.actions.remove && editable && (
          <RemoveMemberDialog member={props.member} remove={props.actions.remove} />
        )}
      </TableCell>
    </TableRow>
  );
}

export function ChurchUsers(props: {
  listPath: string;
  members: ChurchMemberSummary[];
  candidates: AssignableChurchMember[];
  roles: string[];
  actions: ChurchMemberActions;
}) {
  const t = useTranslations('Churches');
  const { Link } = useAppNavigation();

  return (
    <SettingsPage>
      <Button asChild variant="link" className="justify-self-start px-0">
        <Link href={props.listPath}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('back_to_churches')}
        </Link>
      </Button>
      <SettingsHeading
        title={t('members_heading')}
        actions={
          props.actions.add && (
            <AddMemberDialog candidates={props.candidates} add={props.actions.add} />
          )
        }
      />
      {props.members.length ? (
        <Table aria-label={t('members_heading')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('user')}</TableHead>
              <TableHead className="hidden @min-[600px]:table-cell">{t('role_label')}</TableHead>
              <TableHead className="hidden @min-[780px]:table-cell">{t('added')}</TableHead>
              <TableHead className="w-10">
                <span className="sr-only">{t('remove_button')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.members.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                roles={props.roles}
                actions={props.actions}
              />
            ))}
          </TableBody>
        </Table>
      ) : (
        <Empty>
          <UsersRoundIcon aria-hidden="true" />
          <EmptyTitle>{t('no_members')}</EmptyTitle>
        </Empty>
      )}
    </SettingsPage>
  );
}
