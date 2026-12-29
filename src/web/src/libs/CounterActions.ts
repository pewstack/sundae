'use server';

import { counterApp } from '@sundae/app-counter/definition';
import { incrementCounter } from '@sundae/app-counter/queries';
import { CounterValidation } from '@sundae/app-counter/validations';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { appCatalog } from '@/libs/Apps';
import { db } from '@/libs/DB';

/**
 * Adds to the counter the current request is scoped to.
 * @param input - How much to add.
 * @param input.increment - How much to add.
 * @throws {Error} When this deployment does not offer the counter app.
 */
export const incrementCounterAction = async (input: { increment: number }) => {
  if (!appCatalog.offers(counterApp.id)) {
    throw new Error('This deployment does not offer the counter app');
  }

  const { increment } = CounterValidation.parse(input);
  // `x-e2e-random-id` is used for end-to-end testing to make isolated requests
  // The default value is 0 when there is no `x-e2e-random-id` header
  const headersList = await headers();
  const id = Number(headersList.get('x-e2e-random-id')) || 0;

  await incrementCounter({ db, id, increment });

  // The route carries a `[locale]` segment, so revalidate it for every locale
  // rather than only the unprefixed default one.
  revalidatePath('/[locale]/counter', 'page');
};
