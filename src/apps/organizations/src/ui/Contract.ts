/** What an organization call reports back, narrowed to what the UI reacts to. */
export type OrganizationResult = { error?: { code?: string } | null };

/** An organization as the dashboard lists it. */
export type OrganizationSummary = { id: string; name: string };

/** A member of the active organization, as the dashboard lists them. */
export type OrganizationMemberSummary = {
  id: string;
  role: string;
  user: { email: string };
};

/** The organization the current session acts on, with its members. */
export type ActiveOrganizationSummary = {
  id: string;
  name: string;
  members: OrganizationMemberSummary[];
};

/**
 * Organization calls a client lends to this app's UI. The client owns the auth
 * library and decides when to re-read, so each call also refreshes whatever it
 * changed.
 */
export type OrganizationActions = {
  create: (input: { name: string; slug: string }) => Promise<OrganizationResult>;
  invite: (input: { email: string; role: 'member' | 'admin' }) => Promise<OrganizationResult>;
  setActive: (organizationId: string) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
};

/** The call behind the invitation page. */
export type InvitationActions = {
  accept: (invitationId: string) => Promise<OrganizationResult>;
};
