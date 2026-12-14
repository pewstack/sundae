import { faker } from '@faker-js/faker';
import type { APIRequestContext, PlaywrightWorkerArgs } from '@playwright/test';
import { expect, test } from '@playwright/test';

const PASSWORD = 'password123';

const signUp = async (context: APIRequestContext, name: string, email = faker.internet.email()) => {
  const response = await context.post('/api/auth/sign-up/email', {
    data: { email, password: PASSWORD, name },
  });

  expect(response.status()).toBe(200);

  return email;
};

const createOrg = async (context: APIRequestContext, origin: Record<string, string>) => {
  const response = await context.post('/api/auth/organization/create', {
    headers: origin,
    data: { name: 'Acme Inc', slug: `acme-${faker.string.alphanumeric(10).toLowerCase()}` },
  });

  expect(response.status()).toBe(200);
  const organization = await response.json();

  return String(organization.id);
};

const addMember = async (options: {
  playwright: PlaywrightWorkerArgs['playwright'];
  baseURL: string | undefined;
  ownerContext: APIRequestContext;
  organizationId: string;
  role: 'member' | 'admin';
}) => {
  const origin = { Origin: options.baseURL ?? '' };
  const memberContext = await options.playwright.request.newContext({ baseURL: options.baseURL });
  const email = await signUp(memberContext, options.role);

  const invite = await options.ownerContext.post('/api/auth/organization/invite-member', {
    headers: origin,
    data: { email, role: options.role, organizationId: options.organizationId },
  });
  const invitation = await invite.json();

  const accept = await memberContext.post('/api/auth/organization/accept-invitation', {
    headers: origin,
    data: { invitationId: invitation.id },
  });

  expect(accept.status()).toBe(200);

  return { memberContext, email };
};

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

  test.describe('Role permissions', () => {
    test('rejects a member inviting another user', async ({ playwright, baseURL }) => {
      const origin = { Origin: baseURL ?? '' };
      const ownerContext = await playwright.request.newContext({ baseURL });
      await signUp(ownerContext, 'Owner');
      const organizationId = await createOrg(ownerContext, origin);
      const { memberContext } = await addMember({
        playwright,
        baseURL,
        ownerContext,
        organizationId,
        role: 'member',
      });

      const invite = await memberContext.post('/api/auth/organization/invite-member', {
        headers: origin,
        data: {
          email: faker.internet.email(),
          role: 'member',
          organizationId,
        },
      });

      expect(invite.status()).toBe(403);

      await ownerContext.dispose();
      await memberContext.dispose();
    });

    test('rejects a member removing another member', async ({ playwright, baseURL }) => {
      const origin = { Origin: baseURL ?? '' };
      const ownerContext = await playwright.request.newContext({ baseURL });
      await signUp(ownerContext, 'Owner');
      const organizationId = await createOrg(ownerContext, origin);
      const first = await addMember({
        playwright,
        baseURL,
        ownerContext,
        organizationId,
        role: 'member',
      });
      const second = await addMember({
        playwright,
        baseURL,
        ownerContext,
        organizationId,
        role: 'member',
      });

      const remove = await first.memberContext.post('/api/auth/organization/remove-member', {
        headers: origin,
        data: { memberIdOrEmail: second.email, organizationId },
      });

      expect(remove.ok()).toBe(false);

      const listMembers = await ownerContext.get(
        `/api/auth/organization/list-members?organizationId=${organizationId}`,
      );
      const membersResponse = await listMembers.json();

      expect(membersResponse.members).toHaveLength(3);

      await ownerContext.dispose();
      await first.memberContext.dispose();
      await second.memberContext.dispose();
    });

    test('rejects an admin inviting a user as owner', async ({ playwright, baseURL }) => {
      const origin = { Origin: baseURL ?? '' };
      const ownerContext = await playwright.request.newContext({ baseURL });
      await signUp(ownerContext, 'Owner');
      const organizationId = await createOrg(ownerContext, origin);
      const { memberContext: adminContext } = await addMember({
        playwright,
        baseURL,
        ownerContext,
        organizationId,
        role: 'admin',
      });

      const invite = await adminContext.post('/api/auth/organization/invite-member', {
        headers: origin,
        data: {
          email: faker.internet.email(),
          role: 'owner',
          organizationId,
        },
      });

      expect(invite.status()).toBe(403);

      await ownerContext.dispose();
      await adminContext.dispose();
    });
  });
});
