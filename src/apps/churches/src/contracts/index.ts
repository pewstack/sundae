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
  enabled: boolean;
};

/** A church the current user belongs to, as the dashboard lists it. */
export type ChurchSummary = { id: string; name: string; role: string };

export type ChurchListItem = ChurchSummary & {
  path: string;
  members?: { count: number; portraits: { name: string; image: string | null }[] };
};

// A church role and an organization role carry a grant in the same shape, so
// the editor and its contracts are shared rather than mirrored here.
export type { RoleActions, RoleResource, RoleSummary } from '@sundae/app-organizations/contracts';

/**
 * Church calls a client lends to this app. The client owns the request
 * lifecycle, so these arrive as its own server actions.
 */
export type ChurchActions = {
  createChurch: (input: { name: string; slug: string }) => Promise<void>;
  setActiveChurch: (churchId: string) => Promise<void>;
  setChurchApp: (input: { churchId: string; appId: string; enabled: boolean }) => Promise<void>;
};
