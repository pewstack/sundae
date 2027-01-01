import type { PermissionAction, PermissionSet } from '@sundae/libs/registry';

/** What an organization call reports back, narrowed to what the UI reacts to. */
export type OrganizationResult = { error?: { code?: string } | null };

export type CreatedInvitation = { id: string; delivery: 'sent' | 'unconfigured' | 'failed' };

/** An organization as the dashboard lists it. */
export type OrganizationSummary = { id: string; name: string; logo?: string | null };

/** A member of the active organization, as the dashboard lists them. */
export type OrganizationMemberSummary = {
  id: string;
  role: string;
  createdAt: Date;
  isCurrentUser: boolean;
  churches?: { id: string; name: string }[];
  user: { name: string; email: string; image?: string | null };
};

/** The organization shown in this workspace, with its members. */
export type ActiveOrganizationSummary = {
  id: string;
  name: string;
  members: OrganizationMemberSummary[];
  churches?: { id: string; name: string }[];
  invitations: { id: string; email: string; role: string; link: string }[];
};

/**
 * A resource a role can be granted. The title and description arrive
 * translated: the resources belong to apps this package does not own, so it
 * cannot hold their catalogues.
 */
export type RoleResource = {
  key: string;
  group: string;
  groupId: string;
  icon?: string;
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
  create: (input: { name: string }) => Promise<OrganizationResult>;
  update: (input: {
    name: string;
    slug: string;
    timeZone: string;
    weekStart: string;
    logo: string | null;
  }) => Promise<OrganizationResult>;
  cancelInvitation: (id: string) => Promise<void>;
  invite: (input: {
    email: string;
    role: string;
  }) => Promise<CreatedInvitation | { error: { code?: string } }>;
  setActive: (organizationId: string) => Promise<OrganizationResult>;
  changeRole: (input: { memberId: string; role: string }) => Promise<void>;
  assignChurch: (input: { memberId: string; churchId: string; assigned: boolean }) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
};

/** The call behind the invitation page. */
export type InvitationActions = {
  accept: (invitationId: string) => Promise<OrganizationResult & { path?: string }>;
};
