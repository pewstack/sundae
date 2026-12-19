/**
 * Resolves one translation key for an app. A client hands this to an app when
 * it needs strings outside a React tree, where the app cannot reach a hook.
 *
 * Name the keys being asked for: a client whose catalogue is typed hands over
 * a translator narrowed to one namespace, and that only fits a parameter no
 * wider than the keys the namespace holds.
 */
export type AppTranslator<Key extends string = string> = (key: Key) => string;

/**
 * What an app tells its host to put at the head of a page. The host decides
 * what to do with it: a web client returns it from `generateMetadata`, a
 * native one gives it to its navigator.
 */
export type PageMetadata = {
  title: string;
  description?: string;
};
