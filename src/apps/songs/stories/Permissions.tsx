import amelia from '@sundae/first-light/portrait-ab.svg';
import daniel from '@sundae/first-light/portrait-dp.svg';
import lea from '@sundae/first-light/portrait-lm.svg';
import maya from '@sundae/first-light/portrait-mp.svg';
import { Avatar, AvatarImage } from '@sundae/ui-web/components/avatar';
import { Button } from '@sundae/ui-web/components/button';
import { Field } from '@sundae/ui-web/components/field';
import { Label } from '@sundae/ui-web/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/ui-web/components/native-select';
import { Switch } from '@sundae/ui-web/components/switch';
import { CheckIcon, ShieldCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

const actions = ['edit', 'publish', 'share', 'download', 'print'] as const;
const roles = ['viewer', 'contributor', 'editor', 'manager'] as const;
type Action = (typeof actions)[number];
type Role = (typeof roles)[number];
const defaults: Record<Role, readonly Action[]> = {
  viewer: [],
  contributor: ['print'],
  editor: ['edit', 'publish', 'print'],
  manager: actions,
};

const team = [
  { name: 'Daniel Park', art: daniel, role: 'editor' },
  { name: 'Amelia Brooks', art: amelia, role: 'manager' },
  { name: 'Léa Martin', art: lea, role: 'contributor' },
  { name: 'Maya Patel', art: maya, role: 'viewer' },
] as const;

export function Permissions(props: { library: string }) {
  const t = useTranslations('SongsAccess');
  const [selected, setSelected] = useState<string>(team[0].name);
  const [members, setMembers] = useState(() =>
    team.map((member) => ({
      ...member,
      role: member.role,
      allowed: defaults[member.role],
    })),
  );
  const current = members.find((member) => member.name === selected);
  const [saved, setSaved] = useState('');

  function apply(role: Role, allowed: readonly Action[]) {
    setMembers(
      members.map((member) => (member.name === selected ? { ...member, role, allowed } : member)),
    );
    setSaved(t('saved', { name: selected }));
  }

  return (
    <div className="grid gap-6 wrap-anywhere">
      <header className="grid gap-1">
        <h1 className="text-heading-1 text-heading">{t('team')}</h1>
        <p className="text-body-sm text-subtle-foreground">
          {t('team_description', { library: props.library })}
        </p>
      </header>
      <div className="grid items-start gap-6 sm:grid-cols-[2fr_3fr]">
        <ul className="grid gap-1">
          {members.map((member) => (
            <li key={member.name}>
              <Button
                variant="ghost"
                className="w-full justify-start gap-3 p-3 text-start aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                aria-pressed={selected === member.name}
                onClick={() => {
                  setSelected(member.name);
                  setSaved('');
                }}
              >
                <Avatar>
                  <AvatarImage src={member.art} alt="" />
                </Avatar>
                <span className="grid gap-0.5">
                  <span className="text-heading-4">{member.name}</span>
                  <span className="text-caption font-normal">{t(member.role)}</span>
                </span>
              </Button>
            </li>
          ))}
        </ul>
        {current && (
          <section className="grid gap-4 border-t border-border pt-5 sm:border-s sm:border-t-0 sm:ps-6 sm:pt-0">
            <h2 className="flex items-center gap-2 text-heading-3 text-heading">
              <ShieldCheckIcon aria-hidden="true" className="size-5 text-primary" />
              {current.name}
            </h2>
            <Field label={t('role')} description={t(`${current.role}_description`)}>
              <NativeSelect
                value={current.role}
                onChange={(event) => {
                  const role = roles.find((item) => item === event.target.value);
                  if (role) {
                    apply(role, defaults[role]);
                  }
                }}
              >
                {roles.map((role) => (
                  <NativeSelectOption key={role} value={role}>
                    {t(role)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <div className="grid divide-y divide-border">
              {actions.map((action) => (
                <Label key={action} className="justify-between gap-4 py-2 text-label">
                  {t(action)}
                  <Switch
                    checked={current.allowed.includes(action)}
                    onCheckedChange={(checked) => {
                      apply(
                        current.role,
                        checked
                          ? [...current.allowed, action]
                          : current.allowed.filter((item) => item !== action),
                      );
                    }}
                  />
                </Label>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  apply(current.role, defaults[current.role]);
                }}
              >
                {t('reset_role')}
              </Button>
              <output className="flex items-center gap-1 text-caption text-success">
                {saved && <CheckIcon aria-hidden="true" className="size-4" />}
                {saved}
              </output>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
