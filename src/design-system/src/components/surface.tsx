'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { createContext, useContext } from 'react';

// Portals keep React context but lose the CSS variables of their original parent.
const SurfaceTheme = createContext<'stage' | undefined>(undefined);

export function useSurfaceTheme() {
  return useContext(SurfaceTheme);
}

export function Surface(props: React.ComponentProps<'div'> & { 'data-theme'?: 'stage' }) {
  const parentTheme = useSurfaceTheme();
  const theme = props['data-theme'] ?? parentTheme;

  return (
    <SurfaceTheme value={theme}>
      <div
        {...props}
        data-theme={theme}
        data-slot="surface"
        className={cn('bg-background text-foreground', props.className)}
      />
    </SurfaceTheme>
  );
}
