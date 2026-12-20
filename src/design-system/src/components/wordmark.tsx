import { cn } from '@sundae/design-system/lib/utils';

export function SundaeWordmark(props: { src: string; label: string; className?: string }) {
  return (
    <svg
      role="img"
      aria-label={props.label}
      data-slot="wordmark"
      viewBox="-44 -926 3323 987"
      className={cn('h-auto fill-current', props.className)}
    >
      <use href={`${props.src}#wordmark`} />
    </svg>
  );
}

export function SundaeCup(props: { src: string }) {
  return (
    <svg
      aria-hidden="true"
      data-slot="cup"
      viewBox="248 -933.5 1000 1000"
      className="size-6 fill-current"
    >
      <use href={`${props.src}#cup`} />
    </svg>
  );
}
