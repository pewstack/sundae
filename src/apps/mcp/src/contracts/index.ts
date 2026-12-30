/**
 * An external client a member connected to this organization's data.
 *
 * Dates arrive as ISO strings: the list crosses the client's own transport,
 * which this app knows nothing about.
 */
export type ConnectedClient = {
  clientId: string;
  /** What the client called itself when it registered, absent when it gave no name. */
  name: string | null;
  uri: string | null;
  userId: string;
  userName: string;
  userEmail: string;
  scopes: string[];
  connectedAt: string | null;
  lastUsedAt: string | null;
};

/**
 * Connector calls a client lends to this app. The client owns the request
 * lifecycle, so these arrive as its own server actions.
 */
export type McpClientActions = {
  revoke: (input: { clientId: string; userId: string }) => Promise<void>;
};

/** What an external client is asking to be allowed to do. */
export type ConsentRequest = {
  clientName: string | null;
  clientUri: string | null;
  /** Scopes the client asked for, as the authorization request named them. */
  scopes: string[];
  /** The protected resource the tokens would be bound to. */
  resource: string | null;
};

/**
 * The consent decision a client lends to this app. The app knows neither the
 * authorization server nor how the answer travels; it only reports the choice
 * and follows wherever the answer points.
 */
export type McpConsentActions = {
  decide: (input: { accept: boolean }) => Promise<{ url: string }>;
};
