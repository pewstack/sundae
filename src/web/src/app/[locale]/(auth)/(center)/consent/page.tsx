import type { ConsentRequest } from '@sundae/app-mcp/contracts';
import { mcpApp } from '@sundae/app-mcp/definition';
import { findOAuthClient } from '@sundae/app-mcp/queries';
import { createConsentMetadata } from '@sundae/app-mcp/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ConsentFormHost } from '@/components/ConsentFormHost';
import { appCatalog } from '@/libs/Apps';
import { db } from '@/libs/DB';

type ConsentPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'McpConsent' });

  return createConsentMetadata({ t });
}

const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function ConsentPage(props: ConsentPageProps) {
  if (!appCatalog.offers(mcpApp.id)) {
    notFound();
  }

  const searchParams = await props.searchParams;
  const clientId = single(searchParams.client_id);
  const client = clientId === undefined ? null : await findOAuthClient({ db, clientId });

  const request: ConsentRequest | null =
    clientId === undefined
      ? null
      : {
          clientName: client?.name ?? null,
          clientUri: client?.uri ?? null,
          scopes: single(searchParams.scope)?.split(' ').filter(Boolean) ?? [],
          resource: single(searchParams.resource) ?? null,
        };

  // The authorization server signs the query it redirected with, so handing it
  // back unchanged is what ties this answer to that request. A repeated key
  // (`ba_param` names every signed field) must keep every value, not just the
  // first, or the signature it reconstructs won't match.
  const oauthQuery = new URLSearchParams(
    Object.entries(searchParams).flatMap(([key, value]) => {
      const values = Array.isArray(value) ? value : [value].filter((only) => only !== undefined);

      return values.map((only) => [key, only] as [string, string]);
    }),
  ).toString();

  return <ConsentFormHost oauthQuery={oauthQuery} request={request} />;
}
