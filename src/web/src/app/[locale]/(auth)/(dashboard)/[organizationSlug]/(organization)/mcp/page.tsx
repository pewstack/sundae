import { ConnectedClientList } from '@sundae/app-mcp/ui/web';
import { appMenus, mcpConnectorSection } from '@/libs/AppMenus';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPath } from '@/libs/DashboardPaths';
import { redirect } from '@/libs/I18nNavigation';
import {
  canRevokeConnectedClientsAction,
  listConnectedClientsAction,
  revokeConnectedClientAction,
} from '@/libs/McpClientActions';
import { organizationPermissions } from '@/libs/OrganizationPermissions';

export default async function McpPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const { locale } = params;
  const { organizationRoot, organizationId } = await getWorkspace(params);
  if (
    !organizationId ||
    !(await organizationPermissions(organizationId).canOpen(mcpConnectorSection))
  ) {
    return redirect({
      href: organizationPath(organizationRoot, appMenus.organizations.path),
      locale,
    });
  }
  return (
    <ConnectedClientList
      clients={await listConnectedClientsAction(organizationId)}
      canRevoke={await canRevokeConnectedClientsAction(organizationId)}
      actions={{ revoke: revokeConnectedClientAction.bind(null, organizationId) }}
    />
  );
}
