import { cn } from '@sundae/design-system/lib/utils';
import { inputStyles } from './input';

export function Textarea(props: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      rows={3}
      {...props}
      data-slot="textarea"
      className={cn(inputStyles, 'min-h-18 resize-y read-only:bg-muted', props.className)}
    />
  );
}
