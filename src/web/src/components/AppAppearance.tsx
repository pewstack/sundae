import {
  Building2Icon,
  CalendarDaysIcon,
  ChurchIcon,
  ClipboardCheckIcon,
  HashIcon,
  LayoutGridIcon,
  MusicIcon,
  SettingsIcon,
  UserIcon,
  UsersRoundIcon,
} from 'lucide-react';

const icons: Record<string, React.ReactElement> = {
  building: <Building2Icon aria-hidden="true" />,
  church: <ChurchIcon aria-hidden="true" />,
  user: <UserIcon aria-hidden="true" />,
  hash: <HashIcon aria-hidden="true" />,
  calendar: <CalendarDaysIcon aria-hidden="true" />,
  'clipboard-check': <ClipboardCheckIcon aria-hidden="true" />,
  music: <MusicIcon aria-hidden="true" />,
  settings: <SettingsIcon aria-hidden="true" />,
  users: <UsersRoundIcon aria-hidden="true" />,
};

const accents = new Map([
  ['blue', 'var(--color-app-organization)'],
  ['amber', 'var(--color-app-churches)'],
  ['slate', 'var(--color-slate)'],
  ['rose', 'var(--color-app-songs)'],
  ['green', 'var(--color-app-services)'],
  ['orange', 'var(--color-app-people)'],
  ['violet', 'var(--color-app-checkins)'],
]);

export function AppIcon(props: { name?: string }) {
  return icons[props.name ?? ''] ?? <LayoutGridIcon aria-hidden="true" />;
}

export function appColor(accent?: string) {
  return accents.get(accent ?? '') ?? 'var(--color-brand-pine)';
}
