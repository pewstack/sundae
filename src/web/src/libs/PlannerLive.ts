import type { LiveActions, LiveChange, LivePoll } from '@sundae/app-planner/contracts';

export type PlannerLiveAccess = { ticket: string; commands: boolean };

export function plannerLiveActions(access: PlannerLiveAccess): LiveActions {
  // Independent fetches let a command or reconnect bypass a stalled poll.
  async function send<Result>(input: LivePoll | LiveChange, signal: AbortSignal): Promise<Result> {
    const response = await fetch('/api/planner/live', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket: access.ticket, input }),
      cache: 'no-store',
      redirect: 'error',
      signal,
    });
    if (!response.ok) {
      throw new Error('Live request failed');
    }
    const result: Result = await response.json();
    return result;
  }

  return {
    load: async (poll, signal) => await send(poll, signal),
    change: access.commands ? async (input, signal) => await send(input, signal) : undefined,
  };
}
