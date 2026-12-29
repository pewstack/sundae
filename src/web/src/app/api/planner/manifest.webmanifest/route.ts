import { plannerApp } from '@sundae/app-planner/definition';
import { sundaeConfig } from '@sundae/config';
import { appCatalog } from '@/libs/Apps';

export function GET() {
  if (!appCatalog.offers(plannerApp.id)) {
    return new Response(null, { status: 404 });
  }
  return Response.json(
    {
      name: sundaeConfig.name,
      display: 'standalone',
      scope: '/',
      start_url: '/',
      icons: [{ src: '/brand/sundae-mark.svg', sizes: 'any', type: 'image/svg+xml' }],
    },
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
}
