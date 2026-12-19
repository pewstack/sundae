/**
 * An app the deployment offers, with whether the active church runs it.
 *
 * The name and description arrive translated: the list names apps this
 * package does not own, so it cannot hold their catalogues.
 */
export type ChurchApp = {
  id: string;
  name: string;
  description: string;
  required?: boolean;
  enabled: boolean;
};

/** A church the current user belongs to, as the dashboard lists it. */
export type ChurchSummary = { id: string; name: string; role: string };

/**
 * Church calls a client lends to this app's UI. The client owns the request
 * lifecycle, so these arrive as its own server actions.
 */
export type ChurchUiActions = {
  createChurch: (input: { name: string; slug: string }) => Promise<void>;
  setActiveChurch: (churchId: string) => Promise<void>;
  setChurchApp: (input: { churchId: string; appId: string; enabled: boolean }) => Promise<void>;
};
