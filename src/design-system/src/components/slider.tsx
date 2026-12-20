'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Slider as SliderPrimitive } from 'radix-ui';

export function Slider(
  props: Omit<React.ComponentProps<typeof SliderPrimitive.Root>, 'value' | 'defaultValue'> & {
    value?: [number];
    defaultValue?: [number];
    'aria-label': string;
  },
) {
  const {
    'aria-label': label,
    'aria-labelledby': labelledBy,
    'aria-describedby': describedBy,
    'aria-invalid': invalid,
    'aria-valuetext': valueText,
    className,
    ...sliderProps
  } = props;

  return (
    <SliderPrimitive.Root
      {...sliderProps}
      data-slot="slider"
      className={cn(
        'relative flex touch-none items-center select-none data-disabled:opacity-50 data-[orientation=horizontal]:h-control data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-40 data-[orientation=vertical]:w-control data-[orientation=vertical]:flex-col',
        className,
      )}
    >
      <SliderPrimitive.Track className="relative grow overflow-hidden rounded-full bg-border data-[orientation=horizontal]:h-1.5 data-[orientation=vertical]:w-1.5">
        <SliderPrimitive.Range className="absolute rounded-full bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-valuetext={valueText}
        className="relative block size-4 cursor-grab rounded-full border-2 border-primary bg-card shadow-raised after:absolute after:top-1/2 after:left-1/2 after:size-target after:-translate-1/2 active:cursor-grabbing data-disabled:cursor-not-allowed"
      />
    </SliderPrimitive.Root>
  );
}
