import { overviewSchema, plannerViewSchema } from '@sundae/app-planner/validations/view';
import { symmetricDecodeJWT, symmetricEncodeJWT } from 'better-auth/crypto';
import { cookies } from 'next/headers';
import * as z from 'zod';
import { auth, getSession } from '@/libs/Auth';
import type { DashboardParams } from '@/libs/DashboardContext';
import type { PlannerFilters } from '@/libs/PlannerNavigation';
import { getBaseUrl, getI18nPath } from '@/utils/Helpers';

type Scope = DashboardParams & { userId: string; churchId: string };
type History = { entries: { id: string; filters: PlannerFilters }[] };

const name = 'planner-filters';
const schema = z.union([
  z.strictObject({ search: plannerViewSchema.shape.search.unwrap() }),
  overviewSchema
    .pick({ series: true, season: true })
    .refine((value) => value.series ?? value.season),
]);

// Only an opaque visit ID travels in links. Bind the encrypted history to the
// current login and church, including when a slug is reused by another church.
async function filterHistory(scope: Scope) {
  const session = await getSession();
  if (session?.user.id !== scope.userId || !scope.organizationSlug || !scope.churchSlug) {
    return null;
  }
  const path = getI18nPath(`/${scope.organizationSlug}/${scope.churchSlug}/planner`, scope.locale);
  const salt = JSON.stringify([name, session.session.id, scope.userId, scope.churchId]);
  const { secret } = await auth.$context;
  const jar = await cookies();
  const token = jar.get(name)?.value;
  const previous = token ? await symmetricDecodeJWT<History>(token, secret, salt) : null;
  return {
    entries: previous?.entries ?? [],
    async save(entries: History['entries']) {
      // Leave space for the encryption envelope and base64 expansion in a single cookie.
      while (Buffer.byteLength(JSON.stringify(entries)) > 2400) {
        entries.pop();
      }
      const lifetime = Math.ceil((session.session.expiresAt.getTime() - Date.now()) / 1000);
      const value = await symmetricEncodeJWT({ entries }, secret, salt, lifetime);
      jar.set(name, value, {
        path,
        httpOnly: true,
        sameSite: 'lax',
        secure: getBaseUrl().startsWith('https:'),
      });
    },
  };
}

export async function readPlannerFilters(scope: Scope, id?: string) {
  const history = id ? await filterHistory(scope) : null;
  return history?.entries.find((entry) => entry.id === id)?.filters;
}

export async function savePlannerFilters(scope: Scope, input: PlannerFilters) {
  const filters = schema.safeParse(input);
  if (!filters.success) {
    return null;
  }
  const history = await filterHistory(scope);
  if (!history) {
    return null;
  }
  const id = crypto.randomUUID();
  await history.save([{ id, filters: filters.data }, ...history.entries]);
  return id;
}
