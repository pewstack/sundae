import type { ClassValue } from 'clsx';
import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Distinguish custom type sizes and shadows from colours when callers override styles.
const merge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: ['control', 'target', 'timeline-row', 'timeline-gap'],
      shadow: ['raised', 'floating', 'overlay'],
      text: [
        'display-xl',
        'display-lg',
        'heading-1',
        'heading-2',
        'heading-3',
        'heading-4',
        'body-lg',
        'body-md',
        'body-sm',
        'label',
        'caption',
        'caption-bold',
        'micro-uppercase',
        'button-lg',
        'button-md',
        'button-sm',
        'mono-md',
        'chart-section',
        'chart-chord',
        'chart-lyric',
        'stage-chord',
        'stage-lyric',
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
