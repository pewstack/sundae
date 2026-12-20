import { faker } from '@faker-js/faker';
import type { APIRequestContext, PlaywrightWorkerArgs } from '@playwright/test';
import { expect, test } from '@playwright/test';

const PASSWORD = 'password123';

// Several tests run in parallel against one database, and `faker` draws from a
// small pool, so an address that collides would fail a later sign-up
const uniqueEmail = () => `${faker.string.alphanumeric(16).toLowerCase()}@example.com`;

const signUp = async (context: APIRequestContext, name: string, email = uniqueEmail()) => {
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
  role: string;
}) => {
  const origin = { Origin: options.baseURL ?? '' };
  const memberContext = await options.playwright.request.newContext({ baseURL: options.baseURL });
  const email = await signUp(memberContext, options.role);

  const invite = await options.ownerContext.post('/api/auth/organization/invite-member', {
    headers: origin,
    data: { email, role: options.role, organizationId: options.organizationId },
  });

  expect(invite.status()).toBe(200);
  const invitation = await invite.json();

  const accept = await memberContext.post('/api/auth/organization/accept-invitation', {
    headers: origin,
    data: { invitationId: invitation.id },
  });

  expect(accept.status()).toBe(200);

  return { memberContext, email };
};

const hasPermission = async (options: {
  context: APIRequestContext;
  origin: Record<string, string>;
  organizationId: string;
  permissions: Record<string, string[]>;
}) => {
  const response = await options.context.post('/api/auth/organization/has-permission', {
    headers: options.origin,
    data: { organizationId: options.organizationId, permissions: options.permissions },
  });

  if (!response.ok()) {
    return false;
  }

  const body = await response.json();

  return body.success === true;
};

test.describe('Organization', () => {
  test('rejects reserved and malformed organization slugs on creation and updates', async ({
    request,
    baseURL,
  }) => {
    const headers = { Origin: baseURL ?? '' };
    await signUp(request, 'Owner');
    const organizationId = await createOrg(request, headers);
    const slugs = [
      ...['api', 'admin', 'account', 'onboarding', 'sv', 'about', 'counter'].map((slug) => ({
        slug,
        code: 'ORGANIZATION_SLUG_RESERVED',
      })),
      { slug: 'north/east', code: 'INVALID_ORGANIZATION_SLUG' },
      { slug: '..', code: 'INVALID_ORGANIZATION_SLUG' },
    ];
    await Promise.all(
      slugs.map(async ({ slug, code }) => {
        const create = await request.post('/api/auth/organization/create', {
          headers,
          data: { name: 'Reserved', slug },
        });
        expect(create.status()).toBe(400);
        expect(await create.json()).toMatchObject({ code });
        const update = await request.post('/api/auth/organization/update', {
          headers,
          data: { organizationId, data: { slug } },
        });
        expect(update.status()).toBe(400);
        expect(await update.json()).toMatchObject({ code });
      }),
    );
  });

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
          email: uniqueEmail(),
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

      const memberEmail = uniqueEmail();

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
          email: uniqueEmail(),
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
          email: uniqueEmail(),
          role: 'member',
          organizationId: organization.id,
        },
      });
      const invitation = await inviteMember.json();

      await strangerContext.post('/api/auth/sign-up/email', {
        data: {
          email: uniqueEmail(),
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
          email: uniqueEmail(),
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
          email: uniqueEmail(),
          role: 'owner',
          organizationId,
        },
      });

      expect(invite.status()).toBe(403);

      await ownerContext.dispose();
      await adminContext.dispose();
    });

    test('rejects promoting a second owner', async ({ playwright, baseURL }) => {
      const origin = { Origin: baseURL ?? '' };
      const ownerContext = await playwright.request.newContext({ baseURL });
      await signUp(ownerContext, 'Owner');
      const organizationId = await createOrg(ownerContext, origin);
      const { memberContext, email } = await addMember({
        playwright,
        baseURL,
        ownerContext,
        organizationId,
        role: 'member',
      });

      const promote = await ownerContext.post('/api/auth/organization/update-member-role', {
        headers: origin,
        data: { memberIdOrEmail: email, role: 'owner', organizationId },
      });

      expect(promote.ok()).toBe(false);

      const listMembers = await ownerContext.get(
        `/api/auth/organization/list-members?organizationId=${organizationId}`,
      );
      const { members } = await listMembers.json();
      const owners = members.filter((member: { role: string }) => member.role === 'owner');

      expect(owners).toHaveLength(1);

      await ownerContext.dispose();
      await memberContext.dispose();
    });
  });

  test.describe('Custom roles', () => {
    test('grants a custom role only the permissions it names', async ({ playwright, baseURL }) => {
      const origin = { Origin: baseURL ?? '' };
      const ownerContext = await playwright.request.newContext({ baseURL });
      await signUp(ownerContext, 'Owner');
      const organizationId = await createOrg(ownerContext, origin);

      const createRole = await ownerContext.post('/api/auth/organization/create-role', {
        headers: origin,
        data: {
          organizationId,
          role: 'director',
          permission: { 'churches.settings': ['read', 'write'] },
        },
      });

      expect(createRole.status()).toBe(200);

      const { memberContext: directorContext } = await addMember({
        playwright,
        baseURL,
        ownerContext,
        organizationId,
        role: 'director',
      });

      await expect(
        hasPermission({
          context: directorContext,
          origin,
          organizationId,
          permissions: { 'churches.settings': ['write'] },
        }),
      ).resolves.toBe(true);

      await expect(
        hasPermission({
          context: directorContext,
          origin,
          organizationId,
          permissions: { 'organizations.settings': ['write'] },
        }),
      ).resolves.toBe(false);

      await ownerContext.dispose();
      await directorContext.dispose();
    });

    test('grants a plain member nothing', async ({ playwright, baseURL }) => {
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

      await expect(
        hasPermission({
          context: memberContext,
          origin,
          organizationId,
          permissions: { 'churches.settings': ['read'] },
        }),
      ).resolves.toBe(false);

      await ownerContext.dispose();
      await memberContext.dispose();
    });

    test('rejects a custom role named after a built-in one', async ({ playwright, baseURL }) => {
      const origin = { Origin: baseURL ?? '' };
      const ownerContext = await playwright.request.newContext({ baseURL });
      await signUp(ownerContext, 'Owner');
      const organizationId = await createOrg(ownerContext, origin);

      const createRole = await ownerContext.post('/api/auth/organization/create-role', {
        headers: origin,
        data: { organizationId, role: 'admin', permission: {} },
      });

      expect(createRole.ok()).toBe(false);

      await ownerContext.dispose();
    });

    test('rejects a member creating a role', async ({ playwright, baseURL }) => {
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

      const createRole = await memberContext.post('/api/auth/organization/create-role', {
        headers: origin,
        data: { organizationId, role: 'director', permission: {} },
      });

      expect(createRole.ok()).toBe(false);

      await ownerContext.dispose();
      await memberContext.dispose();
    });
  });
});
