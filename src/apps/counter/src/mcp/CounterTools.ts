import { defineMcpTool } from '@sundae/libs/mcp';
import * as z from 'zod';
import { incrementCounter, readCounter } from '../db/queries/CounterStore';
import { CounterValidation } from '../validations/CounterValidation';

// The counter is one shared row rather than one per church, so both tools act
// on the same count the public page shows. `churchId` decides who may touch
// it, not which counter is touched.
const SHARED_COUNTER_ID = 0;

const churchScoped = z.object({ churchId: z.string() });

/**
 * What a connected LLM tool may do with the counter. One tool per action the
 * `counter.value` resource offers, so a role granted only `read` can ask for
 * the count and still be refused the increment.
 */
export const counterMcpTools = [
  defineMcpTool({
    name: 'counter.read_value',
    descrTransKey: 'Counter.tools.read_value',
    input: churchScoped,
    requires: { resource: 'counter.value', action: 'read' },
    run: async (_input, context) => ({
      count: await readCounter({ db: context.runtime.db, id: SHARED_COUNTER_ID }),
    }),
  }),
  defineMcpTool({
    name: 'counter.increment_value',
    descrTransKey: 'Counter.tools.increment_value',
    input: churchScoped.extend(CounterValidation.shape),
    requires: { resource: 'counter.value', action: 'write' },
    run: async (input, context) => ({
      count: await incrementCounter({
        db: context.runtime.db,
        id: SHARED_COUNTER_ID,
        increment: input.increment,
      }),
    }),
  }),
];
