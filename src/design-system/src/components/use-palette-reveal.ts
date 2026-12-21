'use client';

import { useLayoutEffect, useRef } from 'react';
import { useSurfaceAttributes } from './surface';

type Reveal = {
  surface: HTMLElement;
  destination: string;
  previous: string;
  origin: string;
};

function prefersReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function revealPalette(reveal: Reveal) {
  // Capture the incoming layout in both palettes, so only its colors change.
  const { surface, previous, origin } = reveal;
  const root = document.documentElement;
  surface.style.setProperty('--palette-base', previous);
  root.style.setProperty('--palette-origin', origin);
  const transition = document.startViewTransition({
    types: ['app-palette'],
    update() {
      surface.style.removeProperty('--palette-base');
    },
  });
  await transition.finished;
  if (root.style.getPropertyValue('--palette-origin') === origin) {
    root.style.removeProperty('--palette-origin');
  }
}

export function usePaletteReveal() {
  const surface = useSurfaceAttributes();
  const palette = surface['data-palette'];
  const pending = useRef<Reveal | null>(null);

  // Navigation can be asynchronous. Wait for the selected app to actually render.
  useLayoutEffect(() => {
    const reveal = pending.current;
    pending.current = null;
    if (reveal && reveal.destination === palette && !prefersReducedMotion()) {
      void revealPalette(reveal);
    }
  }, [palette]);

  // React capture also reaches the app grid rendered in a portal.
  return (event: React.MouseEvent<HTMLElement>) => {
    pending.current = null;
    if (
      !event.detail ||
      !(event.target instanceof Element) ||
      !palette ||
      surface['data-theme'] === 'stage' ||
      !document.startViewTransition ||
      !CSS.supports('selector(:active-view-transition-type(app-palette))') ||
      prefersReducedMotion()
    ) {
      return;
    }
    const destination = event.target.closest<HTMLElement>('[data-app-palette]')?.dataset.appPalette;
    const workspace = event.currentTarget.closest<HTMLElement>('[data-slot="surface"]');
    if (workspace && destination && destination !== palette) {
      pending.current = {
        surface: workspace,
        destination,
        previous: getComputedStyle(workspace).getPropertyValue('--palette-base'),
        origin: `${event.clientX}px ${event.clientY}px`,
      };
    }
  };
}
