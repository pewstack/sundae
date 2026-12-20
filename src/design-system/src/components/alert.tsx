import { cn } from '@sundae/design-system/lib/utils';
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react';

const variants = {
  info: { icon: InfoIcon, color: 'bg-info-soft text-info' },
  success: { icon: CircleCheckIcon, color: 'bg-success-soft text-success' },
  warning: { icon: TriangleAlertIcon, color: 'bg-warning-soft text-warning' },
  destructive: { icon: CircleAlertIcon, color: 'bg-danger-soft text-destructive' },
};

export function Alert(props: React.ComponentProps<'div'> & { variant?: keyof typeof variants }) {
  const { variant = 'info', children, className, ...alertProps } = props;
  const { icon: Icon, color } = variants[variant];

  return (
    <div
      role={variant === 'destructive' ? 'alert' : 'status'}
      {...alertProps}
      data-slot="alert"
      data-variant={variant}
      className={cn(
        'flex items-start gap-2 rounded-md px-3 py-2 text-body-sm wrap-anywhere',
        color,
        className,
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="grid gap-0.5">{children}</div>
    </div>
  );
}

export function AlertTitle(props: React.ComponentProps<'strong'>) {
  return (
    <strong {...props} data-slot="alert-title" className={cn('font-semibold', props.className)} />
  );
}
