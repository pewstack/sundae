/**
 * Static description of a product app, published by its own `@sundae/app-*`
 * package. It carries no UI and no platform imports so that every client —
 * web today, mobile later — can read the same definition.
 */
export type AppDefinition = {
  /** Stable identifier used to enable the app per deployment */
  id: string;
  /** Path the app mounts at, relative to the locale root */
  path: string;
};
