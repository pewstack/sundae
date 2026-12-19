import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@sundae/design-system/components/accordion';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Label } from '@sundae/design-system/components/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import {
  CircleCheckIcon,
  ContactRoundIcon,
  KeyRoundIcon,
  SettingsIcon,
  UsersRoundIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Role } from './members';
import { roles } from './members';

const areas = [
  {
    id: 'users',
    icon: ContactRoundIcon,
    rights: [
      'invite',
      'cancel_invite',
      'edit_avatar',
      'edit_roles',
      'remove_users',
      'manage_roles',
    ],
  },
  {
    id: 'teams',
    icon: UsersRoundIcon,
    rights: ['create', 'rename', 'delete', 'add', 'remove'],
  },
  {
    id: 'organization',
    icon: SettingsIcon,
    rights: ['edit_org', 'owners', 'delete_org'],
  },
  { id: 'keys', icon: KeyRoundIcon, rights: ['create_key', 'remove_key'] },
] as const;

type Area = (typeof areas)[number];
type Permission = Area['rights'][number];

const samplePermissions: Record<Role, readonly Permission[]> = {
  admin: [
    'invite',
    'cancel_invite',
    'edit_avatar',
    'edit_roles',
    'remove_users',
    'manage_roles',
    'create',
    'rename',
    'delete',
    'add',
    'remove',
    'edit_org',
    'create_key',
    'remove_key',
  ],
  coordinator: ['create', 'rename', 'delete', 'add', 'remove'],
  member: [],
};

function PermissionGroup(props: { area: Area; role: Role }) {
  const t = useTranslations('UserDetails');
  const { id, icon: Icon, rights } = props.area;
  const [allowed, setAllowed] = useState(() =>
    rights.filter((right) => samplePermissions[props.role].includes(right)),
  );
  return (
    <AccordionItem value={id}>
      <AccordionTrigger className="py-4">
        <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
        <span className="flex-1 text-heading-4">{t(id)}</span>
        <span className="flex items-center gap-2 text-caption text-subtle-foreground">
          {allowed.length === rights.length && (
            <CircleCheckIcon aria-hidden="true" className="size-4 text-success" />
          )}
          {t('granted', { count: allowed.length, total: rights.length })}
        </span>
      </AccordionTrigger>
      <AccordionContent>
        <div className="grid gap-3 ps-8 @min-[560px]:grid-cols-2">
          {rights.map((right) => (
            <Label key={right}>
              <Checkbox
                checked={allowed.includes(right)}
                disabled={props.role !== 'coordinator'}
                onCheckedChange={(checked) => {
                  setAllowed(
                    checked ? [...allowed, right] : allowed.filter((value) => value !== right),
                  );
                }}
              />
              {t(right)}
            </Label>
          ))}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

export function Roles() {
  const t = useTranslations('UserDetails');
  return (
    <Tabs defaultValue="coordinator">
      <TabsList aria-label={t('role')}>
        {roles.map((role) => (
          <TabsTrigger key={role} value={role}>
            {t(role)}
          </TabsTrigger>
        ))}
      </TabsList>
      {roles.map((role) => (
        <TabsContent key={role} value={role} forceMount className="data-[state=inactive]:hidden">
          <h2 className="text-heading-3 text-heading">{t(role)}</h2>
          <p className="mb-3 text-body-sm text-subtle-foreground">{t(`${role}_hint`)}</p>
          <Accordion type="multiple" defaultValue={['teams']}>
            {areas.map((area) => (
              <PermissionGroup key={area.id} role={role} area={area} />
            ))}
          </Accordion>
        </TabsContent>
      ))}
    </Tabs>
  );
}
