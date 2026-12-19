/**
 * Counter calls a client lends to this app. The client owns the transport, so
 * the form never knows whether the increment travels over HTTP, a server
 * action or something else.
 */
export type CounterActions = {
  increment: (input: { increment: number }) => Promise<void>;
};
