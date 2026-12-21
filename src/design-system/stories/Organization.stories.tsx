import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import {
  OrganizationForm,
  OrganizationSettings,
  OrganizationWorkspace,
} from './organization/Settings';
import { organization } from './WorkspaceApps';

const meta = preview.meta({
  title: 'Templates/Organization settings',
  tags: ['fictional'],
  parameters: {
    palette: organization.appearance.accent,
    controls: { disable: true },
    docs: {
      description: {
        component:
          'The workspace overview is a static layout for a fictional church. Its blue navigation uses the same spacing and type as the other First Light workspaces. The separate form and roster examples use sample data that resets on reload.',
      },
    },
  },
});

/** Compare the blue settings menu with the three planned app palettes. The overview has no active controls. */
export const Apps = meta.story({
  name: 'Workspace overview',
  tags: ['visual'],
  render: () => <OrganizationWorkspace />,
  async play({ canvas, canvasElement }) {
    const labels = storyMessages();
    await expect(canvas.getByRole('heading', { name: labels.Organization.apps })).toBeVisible();
    await expect(canvas.getByText(labels.Stories.app_songs)).toBeVisible();
    await expect(canvas.getByText(labels.Stories.services)).toBeVisible();
    await expect(canvas.getByText(labels.Stories.people)).toBeVisible();
    await expect(canvasElement.querySelector('button:enabled:not([inert] *)')).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

export const MobileWorkspace = Apps.extend({
  globals: { theme: 'stage', viewport: { value: 'mobile' } },
  render: () => <OrganizationWorkspace />,
});

export const General = meta.story({
  render: () => <OrganizationSettings initial="general" />,
});

export const Users = meta.story({
  render: () => <OrganizationSettings initial="users" />,
  async play({ canvas, userEvent }) {
    const t = storyMessages().Organization;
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
    const roster = within(canvas.getByRole('table', { name: t.users }));
    await expect(roster.queryByText('Amelia Brooks')).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: t.clear }));
    await expect(roster.getByText('Amelia Brooks')).toBeVisible();
  },
});

export const MobileUsers = Users.extend({
  render: () => <OrganizationSettings initial="users" />,
  globals: { viewport: { value: 'mobile' } },
});

export const UserDetails = meta.story({
  render: () => <OrganizationSettings initial="details" />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages();
    const church = canvas.getByRole('checkbox', {
      name: labels.UserDetails.riverside,
    });
    await userEvent.click(church);
    await expect(church).not.toBeChecked();
    await userEvent.click(church);
    await expect(church).toBeChecked();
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
  async play({ canvas, userEvent }) {
    const t = storyMessages().Organization;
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
export const Churches = meta.story({
  render: () => <OrganizationSettings initial="churches" />,
});
export const RolesAndPermissions = meta.story({
  render: () => <OrganizationSettings initial="permissions" />,
  async play({ canvas, userEvent }) {
    const t = storyMessages().UserDetails;
    const write = `${t.permission_write} ${t.organization_settings}`;
    await userEvent.click(canvas.getByRole('tab', { name: t.owner }));
    const fixed = canvas.getByRole('checkbox', { name: write });
    await expect(fixed).toBeChecked();
    await expect(fixed).toBeDisabled();
    await userEvent.click(canvas.getByRole('tab', { name: t.director }));
    const editable = canvas.getByRole('checkbox', { name: write });
    await expect(editable).not.toBeChecked();
    await userEvent.click(editable);
    await expect(editable).toBeChecked();
  },
});
export const Developer = meta.story({
  render: () => <OrganizationSettings initial="developer" />,
});
export const Create = meta.story({ render: () => <OrganizationForm create /> });
