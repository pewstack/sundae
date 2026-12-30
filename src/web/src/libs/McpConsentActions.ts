'use server';

import { headers } from 'next/headers';
import { auth } from '@/libs/Auth';

/**
 * Records the signed-in user's answer to an authorization request.
 *
 * The whole query the authorization server redirected with is handed back
 * untouched: it carries the request and the signature over it, so a decision
 * cannot be replayed against a request the user never saw.
 * @param input - The decision and the query it answers.
 * @param input.accept - Whether the user allowed the client.
 * @param input.oauthQuery - The signed query string the consent page was opened with.
 * @returns Where to send the browser next.
 * @throws {Error} When the query is not a valid pending request.
 */
export const decideConsentAction = async (input: { accept: boolean; oauthQuery: string }) => {
  const result = await auth.api.oauth2Consent({
    headers: await headers(),
    body: { accept: input.accept, oauth_query: input.oauthQuery },
  });

  return { url: result.url };
};
