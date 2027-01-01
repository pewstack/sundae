import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { UsersAuthActions } from '../../contracts';
import messages from '../../locales/en.json';
import { UsersAuthProvider } from '../AuthActions';
import { UserProfile } from './UserProfile';

const button = () => page.getByRole('button', { name: 'Verify email' });
const user = { name: 'Alex', email: 'alex@example.org', emailVerified: false };

describe(UserProfile, () => {
  it('offers verification only when email is configured and the address is unverified', async () => {
    const screen = await render(
      <IntlProvider locale="en" messages={messages}>
        <UserProfile user={user} emailConfigured={false} />
      </IntlProvider>,
    );

    await expect.element(button()).not.toBeInTheDocument();

    await screen.rerender(
      <IntlProvider locale="en" messages={messages}>
        <UserProfile user={{ ...user, emailVerified: true }} emailConfigured />
      </IntlProvider>,
    );

    await expect.element(page.getByText('Email verified')).toBeVisible();
    await expect.element(button()).not.toBeInTheDocument();
  });

  it('allows another request after a failure and confirms the send', async () => {
    const sendVerificationEmail = vi
      .fn<UsersAuthActions['sendVerificationEmail']>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const actions: UsersAuthActions = {
      signIn: vi.fn<UsersAuthActions['signIn']>(),
      signUp: vi.fn<UsersAuthActions['signUp']>(),
      signOut: vi.fn<UsersAuthActions['signOut']>(),
      sendVerificationEmail,
    };
    await render(
      <IntlProvider locale="en" messages={messages}>
        <UsersAuthProvider actions={actions}>
          <UserProfile user={user} emailConfigured />
        </UsersAuthProvider>
      </IntlProvider>,
    );
    await button().click();

    expect(sendVerificationEmail).toHaveBeenCalledWith({ email: user.email, locale: 'en' });
    await expect.element(page.getByText(messages.UserProfile.verification_failed)).toBeVisible();

    await button().click();

    await expect.element(page.getByText(messages.UserProfile.verification_sent)).toBeVisible();
    await expect.element(button()).not.toBeInTheDocument();
  });
});
