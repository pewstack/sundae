import { Fraunces, IBM_Plex_Mono, Inter } from 'next/font/google';

/**
 * The three faces the design system expects, loaded as self-hosted files at
 * build time so no request reaches a font CDN at runtime.
 *
 * Each one defines the custom property `@sundae/ui-web` reads for that family.
 * All three are SIL Open Font License, which a fork of an AGPL project needs.
 */
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-plex-mono',
  display: 'swap',
});

/** Class name that publishes every font variable, applied once on `<html>`. */
export const fontVariables = `${fraunces.variable} ${inter.variable} ${plexMono.variable}`;
