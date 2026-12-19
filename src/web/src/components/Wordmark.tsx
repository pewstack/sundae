import { sundaeConfig } from '@sundae/config';
import { SundaeWordmark } from '@sundae/design-system/components/wordmark';
import { cn } from '@sundae/design-system/lib/utils';

export function Wordmark(props: { className?: string }) {
  if (sundaeConfig.name === 'Sundae') {
    return (
      <SundaeWordmark
        label={sundaeConfig.name}
        className={cn('w-[clamp(108px,16vw,144px)] text-wordmark', props.className)}
        src="/brand/sundae.svg"
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex min-w-0 items-center gap-1.5 font-display text-[clamp(24px,3.8vw,33px)] leading-[1.25] font-[610] tracking-[-0.055em] text-primary',
        props.className,
      )}
    >
      <span
        aria-hidden="true"
        className="size-[1.26em] shrink-0 bg-[url('/brand/sundae-mark.svg')] bg-contain bg-center bg-no-repeat"
      />
      <span className="wrap-anywhere">{sundaeConfig.name}</span>
    </span>
  );
}
