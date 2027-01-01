/** What an authentication call reports back, narrowed to what the UI reacts to. */
export type AuthResult = { error?: { code?: string } | null };

/**
 * The invitation an authentication page was opened for. The client checks that
 * it is still open before handing it over, so the forms can take it at face
 * value.
 */
export type AuthInvitation = { id: string; email: string; organizationName: string };

/**
 * Authentication a client lends to this app. The client owns the request
 * lifecycle and its auth library; the forms own the fields, the validation and
 * the messages.
 */
export type UsersAuthActions = {
  signIn: (credentials: { email: string; password: string }) => Promise<AuthResult>;
  signUp: (input: {
    name: string;
    email: string;
    password: string;
    // An invitation is the one way to register on a deployment that has closed
    // signup, so the endpoint has to see which one asked for the account.
    invitationId?: string;
  }) => Promise<AuthResult>;
  sendVerificationEmail: (input: { email: string; locale: string }) => Promise<boolean>;
  signOut: () => Promise<void>;
};
