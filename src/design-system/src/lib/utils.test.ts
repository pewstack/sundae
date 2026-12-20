import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe(cn, () => {
  it('keeps the Sundae type size when the text colour changes', () => {
    expect(cn('text-heading-3 text-ink', 'text-primary')).toBe('text-heading-3 text-primary');
  });

  it('replaces the type size independently of the text colour', () => {
    expect(cn('text-label text-foreground', 'text-body-sm')).toBe('text-foreground text-body-sm');
  });

  it('allows control sizes and row spacing to be overridden', () => {
    expect(cn('size-control', 'size-7')).toBe('size-7');
    expect(cn('min-h-control', 'min-h-18')).toBe('min-h-18');
    expect(cn('py-2', 'py-timeline-gap')).toBe('py-timeline-gap');
  });

  it('merges shadow sizes independently of the shadow colour', () => {
    expect(cn('shadow-floating', 'shadow-none')).toBe('shadow-none');
    expect(cn('shadow-raised shadow-ink', 'shadow-overlay')).toBe('shadow-ink shadow-overlay');
  });
});
