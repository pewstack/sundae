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

/**
 * A church the current user belongs to, as the dashboard lists it.
 *
 * `inherited` is set when the role is not the stored church membership but an
 * organization owner or admin administering every church their tenant runs.
 */
export type ChurchSummary = { id: string; name: string; role: string; inherited: boolean };

export type ChurchListItem = ChurchSummary & {
  path: string;
  members?: { count: number; portraits: { name: string; image: string | null }[] };
};

/**
 * One membership the church settings' Users tab lists, naming the
 * organization membership its actions take effect on.
 */
export type ChurchMemberSummary = {
  id: string;
  userId: string;
  role: string;
  createdAt: Date;
  isCurrentUser: boolean;
  user: { name: string; email: string; image: string | null };
};

/** An organization member a church may still add, not yet one of its own. */
export type AssignableChurchMember = {
  id: string;
  user: { name: string; email: string; image: string | null };
};

/** A church's own name and logo, as its Preferences tab edits them. */
export type ChurchPreferences = { id: string; name: string; logo: string | null };

/** What a church call reports back, narrowed to what the UI reacts to. */
export type ChurchResult = { error?: { code?: string } | null };

export type ChurchPreferencesActions = {
  update: (input: { name: string; logo: string | null }) => Promise<ChurchResult>;
};

/**
 * Member calls a client lends to the church settings' Users tab.
 */
export type ChurchMemberActions = {
  add?: (memberId: string) => Promise<void>;
  remove?: (memberId: string) => Promise<void>;
  changeRole?: (input: { memberId: string; role: string }) => Promise<void>;
};

/**
 * Church calls a client lends to this app. The client owns the request
 * lifecycle, so these arrive as its own server actions.
 */
export type ChurchActions = {
  createChurch: (input: { name: string }) => Promise<void>;
  setActiveChurch: (churchId: string) => Promise<void>;
  setChurchTimezone: (timezone: string) => Promise<void>;
  setChurchApp: (input: { churchId: string; appId: string; enabled: boolean }) => Promise<void>;
};
