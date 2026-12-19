import type { AppRuntime } from '@sundae/libs/registry';
import { eq } from 'drizzle-orm';
import { getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { counterTable } from '../db';

export const CurrentCount = async (props: { runtime: AppRuntime }) => {
  const t = await getTranslations('CurrentCount');

  // `x-e2e-random-id` is used for end-to-end testing to make isolated requests
  // The default value is 0 when there is no `x-e2e-random-id` header
  const headersList = await headers();
  const id = Number(headersList.get('x-e2e-random-id')) || 0;
  // App tables are not registered on the core connection, so the relational
  // query API (`db.query.counterTable`) is not available here
  const [result] = await props.runtime.db
    .select({ count: counterTable.count })
    .from(counterTable)
    .where(eq(counterTable.id, id))
    .limit(1);
  const count = result?.count ?? 0;

  props.runtime.logger.info('Counter fetched successfully');

  return <div>{t('count', { count })}</div>;
};
