'use client';

import { AcceptInvitationForm } from '@sundae/app-organizations/ui/web';
import { authClient } from '@/libs/AuthClient';
import { selectOrganizationAction } from '@/libs/OrganizationActions';

/**
 * Feeds the organizations app this client's invitation call.
 * @param props Component props.
 * @param props.invitationId Invitation the page was opened for.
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
        const path = await selectOrganizationAction(result.data.member.organizationId);
        return { path };
      },
    }}
  />
);
