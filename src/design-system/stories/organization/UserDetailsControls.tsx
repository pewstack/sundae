import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@sundae/design-system/components/alert-dialog';
import { Avatar } from '@sundae/design-system/components/avatar';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { RadioGroup, RadioGroupItem } from '@sundae/design-system/components/radio-group';
import { cn } from '@sundae/design-system/lib/utils';
import {
  CalendarDaysIcon,
  ClockIcon,
  KeyRoundIcon,
  MailIcon,
  PencilIcon,
  PhoneIcon,
  ShieldCheckIcon,
  UserRoundMinusIcon,
  XIcon,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { AvatarEditor } from '../avatar/AvatarEditor';
import { Portrait } from '../avatar/AvatarOptions';
import type { DetailsProps, Role } from './members';
import { administersOrganization, churches, roles } from './members';

export function MemberPortrait(props: { member: DetailsProps['member']; className?: string }) {
  return (
    <Avatar className={cn('bg-brand-pine-soft', props.className)}>
      <Portrait design={props.member.design} alt="" className="size-full" />
    </Avatar>
  );
}

export function RoleBadge(props: { role: Role }) {
  const t = useTranslations('UserDetails');
  return (
    <Badge>
      <ShieldCheckIcon aria-hidden="true" />
      {t(props.role)}
    </Badge>
  );
}

export function Facts(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  const format = useFormatter();
  const facts = [
    { key: 'email', icon: MailIcon, value: props.member.email },
    { key: 'phone', icon: PhoneIcon, value: props.member.phone },
    {
      key: 'joined',
      icon: CalendarDaysIcon,
      value: format.dateTime(props.member.joined, {
        dateStyle: 'medium',
      }),
    },
    {
      key: 'last_active',
      icon: ClockIcon,
      value: t('recent', { count: 12 + props.member.index * 7 }),
    },
  ] as const;
  return (
    <dl className="grid gap-4">
      {facts.map(({ key, icon: Icon, value }) => (
        <div key={key} className="grid grid-cols-[auto_1fr] items-start gap-x-3">
          <dt className="col-span-2 grid grid-cols-subgrid items-center text-caption text-subtle-foreground">
            <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
            {t(key)}
          </dt>
          <dd className="col-start-2 text-label wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function FormActions() {
  const t = useTranslations('Stories');
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button variant="outline">{t('cancel')}</Button>
      </DialogClose>
      <Button type="submit">{t('save')}</Button>
    </DialogFooter>
  );
}

export function EditAvatar(props: DetailsProps) {
  const t = useTranslations('Organization');
  const common = useTranslations('Stories');
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="group relative inline-flex cursor-pointer rounded-full"
          aria-label={t('edit_avatar')}
        >
          <MemberPortrait member={props.member} className="size-20" />
          <span className="absolute end-0 bottom-0 grid size-7 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground group-hover:bg-primary-hover">
            <PencilIcon aria-hidden="true" className="size-3.5" />
          </span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[96dvh] gap-1 bg-background px-3 py-0 sm:w-[calc(100%-2rem)] sm:max-w-[960px] sm:px-5">
        <DialogHeader className="grid-cols-[1fr_auto] items-center pt-3">
          <DialogTitle>{t('avatar_title', { name: props.member.name })}</DialogTitle>
          <DialogClose asChild>
            <Button size="icon" variant="ghost" aria-label={common('close')}>
              <XIcon aria-hidden="true" />
            </Button>
          </DialogClose>
          <DialogDescription className="col-span-2">
            {t('avatar_description', { organization: common('organization') })}
          </DialogDescription>
        </DialogHeader>
        <AvatarEditor
          initial={props.member.design}
          onSave={(design) => {
            props.update({ design });
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditProfile(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11 min-w-11">
          <PencilIcon aria-hidden="true" />
          {t('edit_profile')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('edit_profile')}</DialogTitle>
          <DialogDescription>{props.member.name}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const title = fields.get('title');
            const phone = fields.get('phone');
            if (typeof title !== 'string' || typeof phone !== 'string') {
              return;
            }
            props.update({
              title: title.trim(),
              phone: phone.trim(),
            });
            setOpen(false);
          }}
        >
          <Field label={t('position')}>
            <Input name="title" defaultValue={props.member.title} required maxLength={70} />
          </Field>
          <Field label={t('phone')}>
            <Input
              name="phone"
              type="tel"
              defaultValue={props.member.phone}
              required
              maxLength={32}
            />
          </Field>
          <FormActions />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChangeRole(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState(props.member.role);
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setRole(props.member.role);
        setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        <Button className="min-h-11">{t('change_role')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('change_role')}</DialogTitle>
          <DialogDescription>{props.member.name}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            props.update({
              role,
              hasKey: administersOrganization(role) && props.member.hasKey,
            });
            setOpen(false);
          }}
        >
          <RadioGroup
            aria-label={t('role')}
            value={role}
            onValueChange={(value) => {
              setRole(roles.find((item) => item === value) ?? props.member.role);
            }}
          >
            {roles.map((item) => (
              <Label
                key={item}
                className="cursor-pointer gap-3 rounded-md border border-border p-3 has-[[data-state=checked]]:border-primary"
              >
                <RadioGroupItem value={item} />
                <span>
                  {t(item)}
                  <span className="mt-1 block text-caption font-normal text-subtle-foreground">
                    {t(`${item}_hint`)}
                  </span>
                </span>
              </Label>
            ))}
          </RadioGroup>
          {props.member.hasKey && !administersOrganization(role) && (
            <p role="alert" className="text-body-sm text-destructive">
              {t('key_warning')}
            </p>
          )}
          <FormActions />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChurchList(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  const joined = props.member.churches;
  return (
    <ul className="divide-y divide-border">
      {churches.map(({ id, tone, icon: Icon }) => {
        const roster = props.members.filter(
          (person) => !person.removed && person.churches.includes(id),
        );
        const checked = joined.includes(id);
        return (
          <li key={id}>
            <Label className="flex cursor-pointer gap-3 py-2.5 pe-2">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', tone)}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <span className="min-w-0 flex-1 text-heading-4 wrap-anywhere">
                {t(id)}
                <span className="block text-caption font-normal text-muted-foreground">
                  {t('people', { count: roster.length })}
                </span>
              </span>
              <Checkbox
                checked={checked}
                aria-label={t(id)}
                onCheckedChange={() => {
                  props.update({
                    churches: checked ? joined.filter((item) => item !== id) : [...joined, id],
                  });
                }}
              />
            </Label>
          </li>
        );
      })}
    </ul>
  );
}

export function Revoke(props: DetailsProps & { apiKey?: boolean }) {
  const t = useTranslations('UserDetails');
  const common = useTranslations('Stories');
  const label = props.apiKey ? t('revoke_key') : t('revoke');
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive-ghost" className="min-h-11 px-2">
          {!props.apiKey && <UserRoundMinusIcon aria-hidden="true" />}
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>
          {props.apiKey ? t('key_confirm') : t('confirm', { name: props.member.name })}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {props.apiKey ? t('key_warning') : t('consequence')}
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline">{common('cancel')}</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button
              variant="destructive"
              onClick={() => {
                props.update(props.apiKey ? { hasKey: false } : { removed: true, hasKey: false });
              }}
            >
              {label}
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ApiKey(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  const format = useFormatter();
  return props.member.hasKey && !props.member.removed ? (
    <div className="flex flex-wrap items-center gap-x-3 text-body-sm">
      <KeyRoundIcon className="size-4 text-muted-foreground" aria-hidden="true" />
      <div className="flex-1 basis-32">
        <p className="text-label">{t('key_name')}</p>
        <p className="text-caption text-muted-foreground">
          {t('expires', {
            date: format.dateTime(new Date('2027-01-15'), {
              dateStyle: 'medium',
            }),
          })}
        </p>
      </div>
      <Revoke {...props} apiKey />
    </div>
  ) : (
    <p className="text-body-sm text-muted-foreground">{t('no_keys')}</p>
  );
}
