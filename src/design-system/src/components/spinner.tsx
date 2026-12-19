import { cn } from '@sundae/design-system/lib/utils';
import { LoaderCircleIcon } from 'lucide-react';

export function Spinner(props: React.ComponentProps<typeof LoaderCircleIcon>) {
  return (
    <LoaderCircleIcon
      aria-hidden="true"
      {...props}
      data-slot="spinner"
      className={cn('size-4 shrink-0 animate-spin', props.className)}
    />
  );
}
