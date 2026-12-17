/** Identifies the icon and accent token a client uses for an app. */
type AppAppearance = {
  icon: string;
  accent: string;
};

/** Describes a native or contributed destination relative to the locale root. */
export type AppSection<Key extends string> = {
  id: string;
  labelKey: Key;
  path: string;
  icon?: string;
  permission?: string;
};

type AppHome<Key extends string> = {
  path: string;
  sections?: readonly AppSection<Key>[];
};

/** Keeps feature references separate from links the shell can render. */
type AppContribution<Key extends string> =
  | { type?: never; id: string; target: string }
  | (AppSection<Key> & { type: 'navigation'; target: `${string}.navigation` });

/** Describes a product app for every client without importing platform UI. */
export type AppDefinition<Key extends string = string> = {
  /** Stable identifier used in deployment configuration and dependencies. */
  id: string;
  /** Fully qualified translation keys in the app's own catalogue. */
  nameKey: Key;
  descriptionKey: Key;
  appearance?: AppAppearance;
  /** Other apps that must be enabled for this app to run. */
  requires?: readonly string[];
  permissions?: readonly string[];
} & (
  | {
      home: AppHome<Key>;
      extensionPoints?: readonly string[];
      contributes?: readonly AppContribution<Key>[];
    }
  | { home?: never; contributes: readonly [AppContribution<Key>, ...AppContribution<Key>[]] }
);
