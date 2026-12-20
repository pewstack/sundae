import { DashboardWorkspace } from '@/components/DashboardWorkspace';
import type { DashboardParams } from '@/libs/DashboardContext';
import {
  getDashboardInvitations,
  getDashboardSession,
  getWorkspace,
} from '@/libs/DashboardContext';
import { getDashboardMenu } from '@/libs/DashboardMenu';

type WorkspaceLayoutProps = {
  children: React.ReactNode;
  params: Promise<DashboardParams>;
};

export default async function WorkspaceLayout(props: WorkspaceLayoutProps) {
  const params = await props.params;
  const [session, context] = await Promise.all([
    getDashboardSession(params.locale),
    getWorkspace(params),
  ]);
  const [menu, invitations] = await Promise.all([
    getDashboardMenu(context),
    getDashboardInvitations(session.user),
  ]);
  const { id, name, email, image } = session.user;

  return (
    <DashboardWorkspace
      key={JSON.stringify([id, context.organizationId, menu.activeChurchId])}
      menu={menu}
      user={{ id, name, email, image }}
      invitations={invitations}
    >
      {props.children}
    </DashboardWorkspace>
  );
}
