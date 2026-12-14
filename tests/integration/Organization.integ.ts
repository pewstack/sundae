import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';

test.describe('Organization', () => {
  test.describe('Multi-tenancy flow', () => {
    test('owner creates an organization, invites a member, and the member accepts', async ({
      playwright,
      baseURL,
    }) => {
      const ownerContext = await playwright.request.newContext({ baseURL });
      const memberContext = await playwright.request.newContext({ baseURL });
      const origin = { Origin: baseURL ?? '' };

      const ownerSignUp = await ownerContext.post('/api/auth/sign-up/email', {
        data: {
          email: faker.internet.email(),
          password: 'password123',
          name: 'Owner',
        },
      });

      expect(ownerSignUp.status()).toBe(200);

      const createOrganization = await ownerContext.post('/api/auth/organization/create', {
        headers: origin,
        data: {
          name: 'Acme Inc',
          slug: `acme-${faker.string.alphanumeric(10).toLowerCase()}`,
        },
      });

      expect(createOrganization.status()).toBe(200);
      const organization = await createOrganization.json();

      const memberEmail = faker.internet.email();

      const inviteMember = await ownerContext.post('/api/auth/organization/invite-member', {
        headers: origin,
        data: {
          email: memberEmail,
          role: 'member',
          organizationId: organization.id,
        },
      });

      expect(inviteMember.status()).toBe(200);
      const invitation = await inviteMember.json();

      const memberSignUp = await memberContext.post('/api/auth/sign-up/email', {
        data: {
          email: memberEmail,
          password: 'password123',
          name: 'Member',
        },
      });

      expect(memberSignUp.status()).toBe(200);

      const acceptInvitation = await memberContext.post(
        '/api/auth/organization/accept-invitation',
        {
          headers: origin,
          data: { invitationId: invitation.id },
        },
      );

      expect(acceptInvitation.status()).toBe(200);

      const listMembers = await ownerContext.get(
        `/api/auth/organization/list-members?organizationId=${organization.id}`,
      );

      expect(listMembers.status()).toBe(200);
      const membersResponse = await listMembers.json();

      expect(membersResponse.members).toHaveLength(2);
      expect(
        membersResponse.members.map((member: { user: { email: string } }) => member.user.email),
      ).toContain(memberEmail.toLowerCase());

      await ownerContext.dispose();
      await memberContext.dispose();
    });

    test("rejects an invitation accept attempt for a user who isn't invited", async ({
      playwright,
      baseURL,
    }) => {
      const ownerContext = await playwright.request.newContext({ baseURL });
      const strangerContext = await playwright.request.newContext({ baseURL });
      const origin = { Origin: baseURL ?? '' };

      await ownerContext.post('/api/auth/sign-up/email', {
        data: {
          email: faker.internet.email(),
          password: 'password123',
          name: 'Owner',
        },
      });

      const createOrganization = await ownerContext.post('/api/auth/organization/create', {
        headers: origin,
        data: {
          name: 'Acme Inc',
          slug: `acme-${faker.string.alphanumeric(10).toLowerCase()}`,
        },
      });
      const organization = await createOrganization.json();

      const inviteMember = await ownerContext.post('/api/auth/organization/invite-member', {
        headers: origin,
        data: {
          email: faker.internet.email(),
          role: 'member',
          organizationId: organization.id,
        },
      });
      const invitation = await inviteMember.json();

      await strangerContext.post('/api/auth/sign-up/email', {
        data: {
          email: faker.internet.email(),
          password: 'password123',
          name: 'Stranger',
        },
      });

      const acceptInvitation = await strangerContext.post(
        '/api/auth/organization/accept-invitation',
        {
          headers: origin,
          data: { invitationId: invitation.id },
        },
      );

      expect(acceptInvitation.status()).toBe(403);

      await ownerContext.dispose();
      await strangerContext.dispose();
    });
  });
});
