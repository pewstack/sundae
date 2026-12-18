import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import { OrganizationForm, OrganizationSettings } from './organization/Settings';

const meta = preview.meta({
  title: 'Templates/Organization settings',
  tags: ['fictional'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          'Explore settings for a fictional church. Each example starts with the same sample roster. Changes stay in the preview and reset when it reloads.',
      },
    },
  },
});

export const General = meta.story({
  render: () => <OrganizationSettings initial="general" />,
});

export const Users = meta.story({
  render: () => <OrganizationSettings initial="users" />,
  async play({ canvas, globals, userEvent }) {
    const t = storyMessages(globals.locale).Organization;
    const search = canvas.getByRole('searchbox', { name: t.search });
    await userEvent.type(search, 'Daniel');
    const row = canvas.getByRole('button', { name: /Daniel Park/u });
    await userEvent.click(row);
    await expect(canvas.getByRole('heading', { name: 'Daniel Park' })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: t.back_to_users }));
    await waitFor(async () => {
      await expect(row).toHaveFocus();
    });
    await expect(search).toHaveValue('Daniel');
    await expect(canvas.queryByText('Amelia Brooks')).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: t.clear }));
    await expect(canvas.getByText('Amelia Brooks')).toBeVisible();
  },
});

export const MobileUsers = Users.extend({
  render: () => <OrganizationSettings initial="users" />,
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
});

export const UserDetails = meta.story({
  render: () => <OrganizationSettings initial="details" />,
  async play({ canvas, canvasElement, globals, userEvent }) {
    const labels = storyMessages(globals.locale);
    const team = canvas.getByRole('checkbox', {
      name: labels.UserDetails.worship,
    });
    await userEvent.click(team);
    await expect(team).not.toBeChecked();
    await userEvent.click(team);
    await expect(team).toBeChecked();
    const page = within(canvasElement.ownerDocument.body);
    const avatar = canvas.getByRole('button', { name: labels.Organization.edit_avatar });
    await userEvent.click(avatar);
    const editor = within(await page.findByRole('dialog'));
    await userEvent.click(editor.getByRole('button', { name: labels.AvatarEditor.save }));
    await expect(
      await canvas.findByRole('button', { name: labels.Organization.edit_avatar }),
    ).toHaveFocus();
    await userEvent.click(canvas.getByRole('button', { name: labels.UserDetails.revoke }));
    const dialog = within(await page.findByRole('alertdialog'));
    const cancel = dialog.getByRole('button', { name: labels.Stories.cancel });
    await expect(cancel).toHaveFocus();
    await userEvent.click(cancel);
    await expect(await canvas.findByRole('heading', { name: 'Amelia Brooks' })).toBeVisible();
  },
});

export const Invitations = meta.story({
  render: () => <OrganizationSettings initial="invitations" />,
  async play({ canvas, globals, userEvent }) {
    const t = storyMessages(globals.locale).Organization;
    const email = 'jordan@example.org';
    await userEvent.type(canvas.getByRole('textbox', { name: t.invite_email_label }), email);
    await userEvent.click(canvas.getByRole('button', { name: t.invite_button }));
    await userEvent.click(canvas.getByRole('tab', { name: t.all_users }));
    await userEvent.click(canvas.getByRole('tab', { name: t.invitations }));
    await expect(canvas.getByRole('button', { name: `${t.cancel_invite} ${email}` })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: `${t.cancel_invite} ${email}` }));
    await expect(canvas.queryByText(email)).not.toBeInTheDocument();
  },
});
export const Teams = meta.story({
  render: () => <OrganizationSettings initial="teams" />,
});
export const RolesAndPermissions = meta.story({
  render: () => <OrganizationSettings initial="permissions" />,
});
export const Apps = meta.story({
  render: () => <OrganizationSettings initial="apps" />,
});
export const Developer = meta.story({
  render: () => <OrganizationSettings initial="developer" />,
});
export const Create = meta.story({ render: () => <OrganizationForm create /> });
