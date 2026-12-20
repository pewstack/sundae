'use client';

import { cn } from '@sundae/design-system/lib/utils';
import type { AppPalette } from '@sundae/libs/registry';
import { createContext, useContext } from 'react';

type SurfaceAttributes = {
  'data-theme'?: 'stage';
  'data-palette'?: AppPalette;
};

// Portals keep React context but lose the CSS variables of their original parent.
const SurfaceTheme = createContext<SurfaceAttributes['data-theme']>(undefined);
const SurfacePalette = createContext<AppPalette | undefined>(undefined);

export function useSurfaceAttributes() {
  return {
    'data-theme': useContext(SurfaceTheme),
    'data-palette': useContext(SurfacePalette),
  };
}

export function Surface(props: React.ComponentProps<'div'> & SurfaceAttributes) {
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
