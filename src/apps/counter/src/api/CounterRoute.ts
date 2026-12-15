import type { AppRuntime } from '@sundae/core/apps';
import { sql } from 'drizzle-orm';
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import * as z from 'zod';
import { counterSchema } from '../db/Schema';
import { CounterValidation } from '../validations/CounterValidation';

/**
 * Builds the HTTP handlers backing the counter app.
 * @param runtime Platform services provided by the host application.
 * @returns Handlers for the host to re-export from a Next.js route file.
 */
export const createCounterRoute = (runtime: AppRuntime) => ({
  PUT: async (request: Request) => {
    const json = await request.json();
    const parse = CounterValidation.safeParse(json);

    if (!parse.success) {
      return NextResponse.json(z.treeifyError(parse.error), { status: 422 });
    }

    // `x-e2e-random-id` is used for end-to-end testing to make isolated requests
    // The default value is 0 when there is no `x-e2e-random-id` header
    const headersList = await headers();
    const id = Number(headersList.get('x-e2e-random-id')) || 0;

    const count = await runtime.db
      .insert(counterSchema)
      .values({ id, count: parse.data.increment })
      .onConflictDoUpdate({
        target: counterSchema.id,
        set: { count: sql`${counterSchema.count} + ${parse.data.increment}` },
      })
      .returning();

    runtime.logger.info('Counter has been incremented');

    return NextResponse.json({
      count: count[0]?.count,
    });
  },
});
