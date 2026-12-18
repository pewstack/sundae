import localFont from 'next/font/local';

/** Publishes the variable Outfit face used throughout First Light. */
const outfit = localFont({
  src: '../fonts/outfit-latin.woff2',
  variable: '--font-outfit',
  weight: '100 900',
  display: 'swap',
  declarations: [{ prop: 'size-adjust', value: '103%' }],
});

export const fontVariables = outfit.variable;
