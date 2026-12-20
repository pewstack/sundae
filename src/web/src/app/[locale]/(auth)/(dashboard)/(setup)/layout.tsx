import { headers } from 'next/headers';
import { DashboardWorkspace } from '@/components/DashboardWorkspace';
import { auth } from '@/libs/Auth';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';
import { getDashboardMenu } from '@/libs/DashboardMenu';

type WorkspaceLayoutProps = {
  children: React.ReactNode;
  params: Promise<DashboardParams>;
};

export default async function WorkspaceLayout(props: WorkspaceLayoutProps) {
  const params = await props.params;
  const [session, context, requestHeaders] = await Promise.all([
    getDashboardSession(params.locale),
    getWorkspace(params),
    headers(),
  ]);
  const [menu, invitations] = await Promise.all([
    getDashboardMenu(context),
    session.user.emailVerified ? auth.api.listUserInvitations({ headers: requestHeaders }) : [],
  ]);
  const { id, name, email, image } = session.user;

  return (
    <DashboardWorkspace
      key={JSON.stringify([id, context.organizationId, menu.activeChurchId])}
      menu={menu}
      user={{ id, name, email, image }}
      invitations={invitations
        .filter((invitation) => invitation.expiresAt > new Date())
        .map((invitation) => ({
          id: invitation.id,
          organizationName: invitation.organizationName,
        }))}
    >
      {props.children}
    </DashboardWorkspace>
  );
}
