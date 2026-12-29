import type { AppRuntime } from '@sundae/libs/registry';
import * as z from 'zod';
import { incrementCounter } from '../db/queries/CounterStore';
import { CounterValidation } from '../validations/CounterValidation';

/**
 * Builds the HTTP handlers backing the counter app.
 * @param runtime - Platform services provided by the host application.
 * @returns Handlers for the host to re-export from its own route file.
 */
export const createCounterRoute = (runtime: AppRuntime) => ({
  PUT: async (request: Request) => {
    const json = await request.json();
    const parse = CounterValidation.safeParse(json);

    if (!parse.success) {
      return Response.json(z.treeifyError(parse.error), { status: 422 });
    }

    // `x-e2e-random-id` is used for end-to-end testing to make isolated requests
    // The default value is 0 when there is no `x-e2e-random-id` header
    const id = Number(request.headers.get('x-e2e-random-id')) || 0;

    const count = await incrementCounter({
      db: runtime.db,
      id,
      increment: parse.data.increment,
    });

    runtime.logger.info('Counter has been incremented');

    return Response.json({ count });
  },
});
