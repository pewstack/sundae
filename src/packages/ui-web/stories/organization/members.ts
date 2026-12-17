import { AudioLinesIcon, BabyIcon, CoffeeIcon, HandHeartIcon, Music2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { defaultAvatar, starters } from '../avatar/artwork';
import { team } from '../Patterns';

export const groups = [
  {
    id: 'worship',
    icon: Music2Icon,
    tone: 'bg-accent text-primary',
  },
  {
    id: 'production',
    icon: AudioLinesIcon,
    tone: 'bg-info-soft text-info',
  },
  {
    id: 'welcome',
    icon: HandHeartIcon,
    tone: 'bg-warning-soft text-warning',
  },
  { id: 'kids', icon: BabyIcon, tone: 'bg-danger-soft text-danger' },
  {
    id: 'hospitality',
    icon: CoffeeIcon,
    tone: 'bg-secondary text-secondary-foreground',
  },
] as const;
type Group = (typeof groups)[number]['id'];
export const roles = ['admin', 'coordinator', 'member'] as const;
export type Role = (typeof roles)[number];
const assignments: Group[][] = [
  ['worship', 'production', 'welcome'],
  ['worship', 'production'],
  ['worship', 'kids'],
  ['production', 'hospitality'],
  ['welcome', 'hospitality'],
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
      groups: assignments[index] ?? [],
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
