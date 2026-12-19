import { cn } from '@sundae/design-system/lib/utils';

export const inputStyles =
  'min-h-11 w-full min-w-0 rounded-sm border border-input bg-field px-3 py-2 text-body-md leading-6 font-normal tracking-[-0.12px] text-card-foreground transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive sm:text-[15px]';

export function Input(props: React.ComponentProps<'input'>) {
  return (
    <input
      {...props}
      data-slot="input"
      className={cn(inputStyles, 'read-only:bg-muted', props.className)}
    />
  );
}
