'use client';

import { Badge } from '@sundae/design-system/components/badge';
import { useTranslations } from 'use-intl';

// The built-in roles are the same in every tenant, so the catalogue can name
// them. A custom role is data, and only the tenant knows what it is called.
const builtInRoleKeys: Record<string, 'role_owner' | 'role_admin' | 'role_member' | undefined> = {
  owner: 'role_owner',
  admin: 'role_admin',
  member: 'role_member',
};

export function useRoleLabel() {
  const t = useTranslations('Organization');
  return (role: string) => {
    const key = Object.hasOwn(builtInRoleKeys, role) ? builtInRoleKeys[role] : undefined;
    return key ? t(key) : role;
  };
}

export function MemberRole(props: { role: string }) {
  const label = useRoleLabel();
  return <Badge variant="secondary">{label(props.role)}</Badge>;
}
