'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Avatar as AvatarPrimitive } from 'radix-ui';

export function Avatar(props: React.ComponentProps<typeof AvatarPrimitive.Root>) {
  return (
    <AvatarPrimitive.Root
      {...props}
      data-slot="avatar"
      className={cn(
        'inline-flex size-7 shrink-0 overflow-hidden rounded-full bg-accent text-accent-foreground',
        props.className,
      )}
    />
  );
}

export function AvatarImage(
  props: React.ComponentProps<typeof AvatarPrimitive.Image> & { alt: string },
) {
  return (
    <AvatarPrimitive.Image
      {...props}
      data-slot="avatar-image"
      className={cn('size-full object-cover', props.className)}
    />
  );
}

export function AvatarFallback(props: React.ComponentProps<typeof AvatarPrimitive.Fallback>) {
  return (
    <AvatarPrimitive.Fallback
      {...props}
      data-slot="avatar-fallback"
      className={cn(
        'flex size-full items-center justify-center text-caption-bold',
        props.className,
      )}
    />
  );
}
