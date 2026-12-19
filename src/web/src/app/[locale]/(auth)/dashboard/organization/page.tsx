import { mcpApp } from '@sundae/app-mcp/definition';
import { ConnectedClientList } from '@sundae/app-mcp/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { OrganizationDashboardHost } from '@/components/OrganizationDashboardHost';
import { appCatalog } from '@/libs/Apps';
import {
  canRevokeConnectedClientsAction,
  listConnectedClientsAction,
  revokeConnectedClientAction,
} from '@/libs/McpClientActions';
import {
  deleteOrganizationRoleAction,
  listOrganizationRolesAction,
  saveOrganizationRoleAction,
} from '@/libs/OrganizationRoleActions';
import { roleResourcesFor } from '@/libs/RoleResources';

export default async function OrganizationPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);

  return (
    <>
      <OrganizationDashboardHost
        roles={await listOrganizationRolesAction()}
        resources={await roleResourcesFor(appCatalog.apps)}
        roleActions={{ save: saveOrganizationRoleAction, remove: deleteOrganizationRoleAction }}
      />
      {appCatalog.offers(mcpApp.id) && (
        <div className="mt-8">
          <ConnectedClientList
            clients={await listConnectedClientsAction()}
            canRevoke={await canRevokeConnectedClientsAction()}
            actions={{ revoke: revokeConnectedClientAction }}
          />
        </div>
      )}
    </>
  );
}
