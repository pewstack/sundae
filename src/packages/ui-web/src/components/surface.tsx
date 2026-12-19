'use client';

import { cn } from '@sundae/ui-web/lib/utils';
import { createContext, useContext } from 'react';

// Portals keep React context but lose the CSS variables of their original parent.
const SurfaceTheme = createContext<'stage' | undefined>(undefined);
const SurfacePalette = createContext<string | undefined>(undefined);

export function useSurfaceTheme() {
  return useContext(SurfaceTheme);
}

export function useSurfaceAttributes() {
  return { 'data-theme': useSurfaceTheme(), 'data-palette': useContext(SurfacePalette) };
}

export function Surface(
  props: React.ComponentProps<'div'> & { 'data-theme'?: 'stage'; 'data-palette'?: string },
) {
  const parent = useSurfaceAttributes();
  const theme = props['data-theme'] ?? parent['data-theme'];
  const palette = props['data-palette'] ?? parent['data-palette'];

  return (
    <SurfaceTheme value={theme}>
      <SurfacePalette value={palette}>
        <div
          {...props}
          data-theme={theme}
          data-palette={palette}
          data-slot="surface"
          className={cn('bg-background text-foreground', props.className)}
        />
      </SurfacePalette>
    </SurfaceTheme>
  );
}
