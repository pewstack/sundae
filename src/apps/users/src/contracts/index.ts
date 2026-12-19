/** What an authentication call reports back, narrowed to what the UI reacts to. */
export type AuthResult = { error?: { code?: string } | null };

/**
 * Authentication a client lends to this app. The client owns the request
 * lifecycle and its auth library; the forms own the fields, the validation and
 * the messages.
 */
export type UsersAuthActions = {
  signIn: (credentials: { email: string; password: string }) => Promise<AuthResult>;
  signUp: (input: { name: string; email: string; password: string }) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};
