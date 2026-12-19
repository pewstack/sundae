'use client';

import { Badge } from '@sundae/design-system/components/badge';
import { useTranslations } from 'use-intl';

export function MemberRole(props: { role: string }) {
  const t = useTranslations('Organization');
  const role = props.role === 'owner' || props.role === 'admin' ? props.role : 'member';

  return <Badge variant="secondary">{t(`role_${role}`)}</Badge>;
}
