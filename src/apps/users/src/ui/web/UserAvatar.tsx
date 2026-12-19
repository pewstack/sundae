import { Avatar, AvatarFallback, AvatarImage } from '@sundae/design-system/components/avatar';
import { cn } from '@sundae/design-system/lib/utils';

const avatarColors = [
  'bg-accent text-primary',
  'bg-info-soft text-info',
  'bg-warning-soft text-warning',
  'bg-danger-soft text-danger',
];

export function UserAvatar(props: {
  user: { name: string; image?: string | null };
  className?: string;
}) {
  const initials = props.user.name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');
  return (
    <Avatar
      aria-hidden="true"
      className={cn(
        avatarColors[(props.user.name.codePointAt(0) ?? 0) % avatarColors.length],
        props.className,
      )}
    >
      {props.user.image && (
        <AvatarImage src={props.user.image} alt="" referrerPolicy="no-referrer" />
      )}
      <AvatarFallback>{initials.toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
