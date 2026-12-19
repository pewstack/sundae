import { cn } from '@sundae/design-system/lib/utils';
import { ChevronDownIcon } from 'lucide-react';
import { inputStyles } from './input';

export function NativeSelect(props: React.ComponentProps<'select'>) {
  return (
    <div className="relative" data-slot="native-select-wrapper">
      <select
        {...props}
        data-slot="native-select"
        className={cn(inputStyles, 'cursor-pointer appearance-none pr-10', props.className)}
      />
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

export function NativeSelectOption(props: React.ComponentProps<'option'>) {
  return <option {...props} data-slot="native-select-option" />;
}
