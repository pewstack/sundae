/** Identifies the icon and accent token a client uses for an app. */
type AppAppearance = {
  icon: string;
  accent: string;
};

/**
 * Declares an app-owned action. `key` is a stable identifier used in grants and
 * menu entries; only the `TransKey` fields are looked up in a translation catalogue.
 */
export type AppPermission<TransKey extends string> = {
  key: string;
  titleTransKey: TransKey;
  descrTransKey: TransKey;
};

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
