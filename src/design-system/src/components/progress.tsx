'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Progress as ProgressPrimitive } from 'radix-ui';

export function Progress(
  props: React.ComponentProps<typeof ProgressPrimitive.Root> & {
    value: number;
    max?: number;
    variant?: 'bar' | 'ring';
    'aria-label': string;
  },
) {
  const { value, max = 100, variant = 'bar', className, ...progressProps } = props;
  const limit = Number.isFinite(max) && max > 0 ? max : 100;
  const current = Number.isFinite(value) ? Math.min(limit, Math.max(0, value)) : 0;
  const percent = (current / limit) * 100;
  const ring = variant === 'ring';

  return (
    <ProgressPrimitive.Root
      {...progressProps}
      data-slot="progress"
      data-variant={variant}
      max={limit}
      value={current}
      className={cn(
        ring
          ? 'size-4 shrink-0 text-primary'
          : 'h-1.5 w-full overflow-hidden rounded-full bg-border',
        className,
      )}
    >
      {ring ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          strokeWidth="3"
          className="-rotate-90"
        >
          <circle cx="10" cy="10" r="8" className="stroke-border" />
          <circle
            cx="10"
            cy="10"
            r="8"
            stroke="currentColor"
            pathLength="100"
            strokeDasharray={`${percent} 100`}
            strokeLinecap={current ? 'round' : 'butt'}
          />
        </svg>
      ) : (
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      )}
    </ProgressPrimitive.Root>
  );
}
