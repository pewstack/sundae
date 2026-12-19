import type { PermissionAction, PermissionSet } from '@sundae/libs/registry';

/** What an organization call reports back, narrowed to what the UI reacts to. */
export type OrganizationResult = { error?: { code?: string } | null };

/** An organization as the dashboard lists it. */
export type OrganizationSummary = { id: string; name: string };

/** A member of the active organization, as the dashboard lists them. */
export type OrganizationMemberSummary = {
  id: string;
  role: string;
  user: { name: string; email: string; image?: string | null };
};

/** The organization the current session acts on, with its members. */
export type ActiveOrganizationSummary = {
  id: string;
  name: string;
  members: OrganizationMemberSummary[];
};

/**
 * A resource a role can be granted. The title and description arrive
 * translated: the resources belong to apps this package does not own, so it
 * cannot hold their catalogues.
 */
export type RoleResource = {
  key: string;
  actions: readonly PermissionAction[];
  title: string;
  description: string;
};

/** A role an organization or a church defines, with what it grants. */
export type RoleSummary = { name: string; permissions: PermissionSet };

/**
 * Role calls a client lends to the editor. The same two serve either level,
 * since a grant has one shape wherever it is held.
 */
export type RoleActions = {
  save: (input: { name: string; permissions: PermissionSet }) => Promise<void>;
  remove: (name: string) => Promise<void>;
};

/**
 * Organization calls a client lends to this app. The client owns the auth
 * library and decides when to re-read, so each call also refreshes whatever it
 * changed.
 */
export type OrganizationActions = {
  create: (input: { name: string; slug: string }) => Promise<OrganizationResult>;
  invite: (input: { email: string; role: string }) => Promise<OrganizationResult>;
  setActive: (organizationId: string) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
};

/** The call behind the invitation page. */
export type InvitationActions = {
  accept: (invitationId: string) => Promise<OrganizationResult>;
};
