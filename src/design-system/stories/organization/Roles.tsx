import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@sundae/design-system/components/accordion';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Label } from '@sundae/design-system/components/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { CalendarDaysIcon, ChurchIcon, CircleCheckIcon, SettingsIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Role } from './members';
import { administersOrganization, roles } from './members';

const areas = [
  {
    id: 'organization',
    icon: SettingsIcon,
    resources: [
      'organization_settings',
      'organization_members',
      'organization_invitations',
      'organization_roles',
    ],
  },
  {
    id: 'churches',
    icon: ChurchIcon,
    resources: ['church_settings', 'church_members', 'church_apps'],
  },
  {
    id: 'services',
    icon: CalendarDaysIcon,
    resources: ['service_plans', 'song_library'],
  },
] as const;

const actions = ['read', 'write'] as const;

type Area = (typeof areas)[number];
type Resource = Area['resources'][number];
type Action = (typeof actions)[number];
type Grant = Partial<Record<Resource, readonly Action[]>>;

const sampleGrants: Record<Role, Grant> = {
  owner: {},
  admin: {},
  member: { organization_members: ['read'], service_plans: ['read'] },
  director: {
    church_members: ['read', 'write'],
    church_apps: ['read'],
    service_plans: ['read', 'write'],
    song_library: ['read'],
  },
};

function PermissionGroup(props: { area: Area; role: Role }) {
  const t = useTranslations('UserDetails');
  const { id, icon: Icon, resources } = props.area;
  const fixed = administersOrganization(props.role);
  const [grant, setGrant] = useState<Grant>(() => sampleGrants[props.role]);
  const total = resources.length * actions.length;
  const granted = fixed
    ? total
    : resources.reduce((count, resource) => count + (grant[resource]?.length ?? 0), 0);
  return (
    <AccordionItem value={id}>
      <AccordionTrigger className="py-4">
        <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
        <span className="flex-1 text-heading-4">{t(id)}</span>
        <span className="flex items-center gap-2 text-caption text-subtle-foreground">
          {granted === total && (
            <CircleCheckIcon aria-hidden="true" className="size-4 text-success" />
          )}
          {t('granted', { count: granted, total })}
        </span>
      </AccordionTrigger>
      <AccordionContent>
        <div className="grid gap-3 ps-8">
          {resources.map((resource) => (
            <div key={resource} className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="min-w-0 flex-1 basis-44 text-body-sm wrap-anywhere">
                {t(resource)}
              </span>
              {actions.map((action) => {
                const allowed = fixed || Boolean(grant[resource]?.includes(action));
                return (
                  <Label key={action}>
                    <Checkbox
                      checked={allowed}
                      disabled={fixed}
                      aria-label={`${t(`permission_${action}`)} ${t(resource)}`}
                      onCheckedChange={(checked) => {
                        const current = grant[resource] ?? [];
                        setGrant({
                          ...grant,
                          [resource]: checked
                            ? [...current, action]
                            : current.filter((item) => item !== action),
                        });
                      }}
                    />
                    {t(`permission_${action}`)}
                  </Label>
                );
              })}
            </div>
          ))}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

export function Roles() {
  const t = useTranslations('UserDetails');
  return (
    <Tabs defaultValue="member">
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
          <Accordion type="multiple" defaultValue={['organization']}>
            {areas.map((area) => (
              <PermissionGroup key={area.id} role={role} area={area} />
            ))}
          </Accordion>
        </TabsContent>
      ))}
    </Tabs>
  );
}
