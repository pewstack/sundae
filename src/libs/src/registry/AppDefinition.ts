/** Names a palette shared by clients. Each client owns the color values. */
export type AppPalette =
  | 'pine'
  | 'blue'
  | 'rose'
  | 'amber'
  | 'slate'
  | 'green'
  | 'orange'
  | 'violet';

type AppAppearance = {
  icon: string;
  palette: AppPalette;
};

/** What a role may do with a resource. Reading never implies writing. */
export type PermissionAction = 'read' | 'write';

/**
 * Declares an app-owned resource. `key` is a stable identifier used in grants
 * and menu entries, namespaced by the app that owns it (`churches.settings`);
 * only the `TransKey` fields are looked up in a translation catalogue.
 */
export type AppPermission<TransKey extends string> = {
  key: string;
  /** Actions this resource offers. A resource may be read-only. */
  actions: readonly PermissionAction[];
  titleTransKey: TransKey;
  descrTransKey: TransKey;
};

/**
 * What a role may do, as resource key to the actions it allows. One shape
 * carries a grant at either level, so the same rule decides both.
 */
export type PermissionSet = Readonly<Record<string, readonly PermissionAction[]>>;

/**
 * Describes a product app for every client. It names what the app is and what it
 * can do; where it is mounted and how it is reached belongs to the client.
 */
export type AppDefinition<TransKey extends string = string> = {
  /** Stable identifier used in deployment configuration and dependencies. */
  id: string;
  /** Fully qualified translation keys in the app's own catalogue. */
  nameTransKey: TransKey;
  descriptionTransKey: TransKey;
  appearance?: AppAppearance;
  /**
   * Marks a platform app every deployment runs. Required apps are offered
   * without being listed in the deployment configuration and cannot be
   * switched off for a church, so nothing records their state per church.
   */
  required?: boolean;
  /** Other apps that must be enabled for this app to run. */
  depends_on?: readonly string[];
  permissions?: readonly AppPermission<TransKey>[];
};
