import { cn } from '@sundae/design-system/lib/utils';
import { BanIcon, CheckIcon, CircleDashedIcon, ClockIcon, InfoIcon } from 'lucide-react';

const variants = {
  neutral: { icon: CircleDashedIcon, color: 'text-secondary-foreground' },
  success: { icon: CheckIcon, color: 'text-success' },
  warning: { icon: ClockIcon, color: 'text-warning' },
  destructive: { icon: BanIcon, color: 'text-destructive' },
  info: { icon: InfoIcon, color: 'text-info' },
};

export function Status(
  props: React.ComponentProps<'span'> & {
    variant?: keyof typeof variants;
    children: React.ReactNode;
  },
) {
  const { variant = 'neutral', children, className, ...statusProps } = props;
  const { icon: Icon, color } = variants[variant];

  return (
    <span
      {...statusProps}
      data-slot="status"
      data-variant={variant}
      className={cn('inline-flex items-center gap-1.5 text-caption-bold', color, className)}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}
