/**
 * Shape of the repository-level configuration file.
 *
 * The values live in `sundae.config.ts` at the repository root and are read at
 * build time. Only the contract lives here, so web and mobile agree on it
 * without either owning it.
 */
export type SundaeConfig = {
  /** Product name shown in client chrome. */
  name: string;
  i18n: {
    locales: string[];
    defaultLocale: string;
  };
  /** What this deployment allows, beyond the product identity itself. */
  settings: {
    /** Whether a visitor may create their own account. */
    allowSignup: boolean;
    /** Identifiers of the product apps this build ships. */
    apps: string[];
  };
};
