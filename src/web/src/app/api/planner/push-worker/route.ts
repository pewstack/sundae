import { plannerApp } from '@sundae/app-planner/definition';
import { appCatalog } from '@/libs/Apps';

// A narrow registration scope keeps the notification worker away from page navigation.
const worker = `
self.addEventListener('push', event => {
  const { title, link, id } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, {
    tag: id, data: link, icon: '/apple-touch-icon.png'
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const link = new URL(event.notification.data);
  if (link.origin === self.location.origin) {
    event.waitUntil(self.clients.openWindow(link.href));
  }
});
`;

export function GET() {
  return appCatalog.offers(plannerApp.id)
    ? new Response(worker, {
        headers: {
          'Content-Type': 'text/javascript',
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    : new Response(null, { status: 404 });
}
