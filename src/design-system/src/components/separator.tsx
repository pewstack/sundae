import { cn } from '@sundae/design-system/lib/utils';
import { Separator as SeparatorPrimitive } from 'radix-ui';

export function Separator(props: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
  return (
    <SeparatorPrimitive.Root
      decorative
      {...props}
      data-slot="separator"
      className={cn(
        'shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px data-[orientation=vertical]:self-stretch',
        props.className,
      )}
    />
  );
}
