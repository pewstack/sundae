import {
  Building2Icon,
  CalendarDaysIcon,
  ChurchIcon,
  ClipboardCheckIcon,
  HashIcon,
  LayoutGridIcon,
  ListMusicIcon,
  MusicIcon,
  NotebookPenIcon,
  SettingsIcon,
  ShieldCheckIcon,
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
  'list-music': <ListMusicIcon aria-hidden="true" />,
  notebook: <NotebookPenIcon aria-hidden="true" />,
  shield: <ShieldCheckIcon aria-hidden="true" />,
  grid: <LayoutGridIcon aria-hidden="true" />,
  settings: <SettingsIcon aria-hidden="true" />,
  users: <UsersRoundIcon aria-hidden="true" />,
};

export function AppIcon(props: { name?: string }) {
  return icons[props.name ?? ''] ?? <LayoutGridIcon aria-hidden="true" />;
}
