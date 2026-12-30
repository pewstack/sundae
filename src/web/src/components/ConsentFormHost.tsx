'use client';

import type { ConsentRequest } from '@sundae/app-mcp/contracts';
import { ConsentForm } from '@sundae/app-mcp/ui/web';
import { decideConsentAction } from '@/libs/McpConsentActions';

/**
 * Lends the connector app this client's consent call and its navigation.
 *
 * The answer points at an absolute redirect the authorization server chose,
 * which is a full page load rather than a route change, so the app receives
 * the navigation instead of reaching for a router it must not know about.
 * @param props - The request to decide and the signed query it answers.
 * @returns The consent screen, wired to this client.
 */
export const ConsentFormHost = (props: { request: ConsentRequest | null; oauthQuery: string }) => (
  <ConsentForm
    request={props.request}
    actions={{
      decide: async ({ accept }) =>
        await decideConsentAction({ accept, oauthQuery: props.oauthQuery }),
    }}
    onDecided={(url) => {
      window.location.href = url;
    }}
  />
);
