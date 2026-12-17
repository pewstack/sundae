/** Identifies the icon and accent token a client uses for an app. */
type AppAppearance = {
  icon: string;
  accent: string;
};

/** Declares an app-owned action with translation keys for its title and description. */
type AppPermission<Key extends string> = {
  key: string;
  title: Key;
  descr: Key;
};

/** Describes a native or contributed destination relative to the locale root. */
export type AppSection<Key extends string> = {
  id: string;
  labelKey: Key;
  path: string;
  icon?: string;
  /** References a permission declared by the app providing this link. */
  permission?: string;
};

type AppHome<Key extends string> = {
  path: string;
  sections?: readonly AppSection<Key>[];
};

/** Names a feature or menu link this app adds to another app's target. */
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
  depends_on?: readonly string[];
  permissions?: readonly AppPermission<Key>[];
} & (
  | {
      home: AppHome<Key>;
      extensionPoints?: readonly string[];
      contributes?: readonly AppContribution<Key>[];
    }
  | { home?: never; contributes: readonly [AppContribution<Key>, ...AppContribution<Key>[]] }
);
