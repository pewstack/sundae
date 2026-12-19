import { describe, expect, it } from 'vitest';
import { invitationAdmitsSignUp } from './Invitations';

describe(invitationAdmitsSignUp, () => {
  const invitation = { id: 'inv-1', email: 'Invited@Example.org', organizationName: 'Acme' };

  it('admits the address the invitation was sent to, whatever its casing', () => {
    expect(invitationAdmitsSignUp({ invitation, email: 'invited@example.org' })).toBeTruthy();
  });

  it('refuses another address', () => {
    expect(invitationAdmitsSignUp({ invitation, email: 'someone@example.org' })).toBeFalsy();
  });

  it('refuses a sign-up that carries no invitation', () => {
    expect(invitationAdmitsSignUp({ invitation: null, email: 'invited@example.org' })).toBeFalsy();
  });
});
