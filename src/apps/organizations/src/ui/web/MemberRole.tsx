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

/**
 * Names the role a member holds, at either level.
 * @param props The role to name.
 * @returns A badge naming the role.
 */
export function MemberRole(props: { role: string }) {
  const t = useTranslations('Organization');
  const key = builtInRoleKeys[props.role];

  return <Badge variant="secondary">{key ? t(key) : props.role}</Badge>;
}
