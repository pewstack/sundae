import { AnchorIcon, BuildingIcon, MountainIcon, SproutIcon, WavesIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { defaultAvatar, starters } from '../avatar/artwork';
import { team } from '../Patterns';

export const churches = [
  {
    id: 'riverside',
    icon: WavesIcon,
    tone: 'bg-accent text-primary',
  },
  {
    id: 'downtown',
    icon: BuildingIcon,
    tone: 'bg-info-soft text-info',
  },
  {
    id: 'northside',
    icon: MountainIcon,
    tone: 'bg-warning-soft text-warning',
  },
  { id: 'harbor', icon: AnchorIcon, tone: 'bg-danger-soft text-danger' },
  {
    id: 'hillside',
    icon: SproutIcon,
    tone: 'bg-secondary text-secondary-foreground',
  },
] as const;
type Church = (typeof churches)[number]['id'];
const builtInRoles = ['owner', 'admin', 'member'] as const;
/** A role the organization defined itself, alongside the built-in three. */
const customRoles = ['director'] as const;
export const roles = [...builtInRoles, ...customRoles] as const;
export type Role = (typeof roles)[number];
/** Roles an invitation can carry: ownership moves by transfer, never by invite. */
export const invitableRoles = roles.filter((role) => role !== 'owner');

/**
 * Tells whether a role holds every permission without being able to lose one.
 * @param role Role assigned to a member of the organization.
 * @returns True for the built-in roles that administer the organization.
 */
export function administersOrganization(role: Role) {
  return role === 'owner' || role === 'admin';
}

const memberships: Church[][] = [
  ['riverside', 'downtown', 'northside'],
  ['riverside', 'downtown'],
  ['riverside', 'harbor'],
  ['downtown', 'hillside'],
  ['northside', 'hillside'],
];
const people = team.filter((person) => person.name !== null);

export function useMembers() {
  const t = useTranslations('Stories');
  const [members, setMembers] = useState(() =>
    people.map((person, index) => ({
      name: person.name,
      design: starters[index] ?? defaultAvatar,
      index,
      joined: new Date(Date.UTC(2024, 2 + index, 17)),
      title: t(person.role),
      email: `${person.name.split(' ')[0]?.toLowerCase()}@grace.example`,
      phone: `+1 (415) 555-014${index}`,
      role: roles[index] ?? 'member',
      churches: memberships[index] ?? [],
      hasKey: index === 0,
      removed: false,
    })),
  );
  const [selected, setSelected] = useState(0);
  const member = members[selected] ?? members[0];
  if (!member) {
    throw new Error('Missing sample member');
  }
  function update(patch: Partial<(typeof members)[number]>) {
    setMembers(members.map((item, index) => (index === selected ? { ...item, ...patch } : item)));
  }
  return { member, members, setSelected, update };
}

export type DetailsProps = Pick<ReturnType<typeof useMembers>, 'member' | 'members' | 'update'>;
