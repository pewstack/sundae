import type { AppMenuManifest } from '@sundae/libs/registry';

/**
 * Where this client mounts each app and what its menu lists. The shell owns
 * information architecture, so routes live here rather than in `AppDefinition`.
 *
 * A section's `appId` names the app that owns the destination. Pointing it at
 * another app lists that app's page inside this menu, and the section appears
 * only while that app is enabled and the user may reach it.
 *
 * Every path declared here needs a matching route under `src/app`.
 */
export const appMenus = {
  counter: { path: '/counter' },
} as const satisfies Record<string, AppMenuManifest<string>>;
