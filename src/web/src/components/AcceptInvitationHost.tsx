'use client';

import { AcceptInvitationForm } from '@sundae/app-organizations/ui/web';
import { authClient, selectJoinedOrganization } from '@/libs/AuthClient';

/**
 * Feeds the organizations app this client's invitation call.
 * @param props - Component props.
 * @param props.invitationId - Invitation the page was opened for.
 * @returns The invitation form, wired to this client.
 */
export const AcceptInvitationHost = (props: { invitationId: string }) => (
  <AcceptInvitationForm
    invitationId={props.invitationId}
    actions={{
      accept: async (invitationId) => {
        const result = await authClient.organization.acceptInvitation({ invitationId });
        if (result.error) {
          return result;
        }
        const path = await selectJoinedOrganization(result.data.member.organizationId);
        return { path };
      },
    }}
  />
);
