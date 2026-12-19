import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { Library } from './Library';
import en from './locales/en.json';
import fr from './locales/fr.json';
import { songsPreview } from './Story';

const meta = preview.meta({
  ...songsPreview,
  tags: ['fictional'],
  title: 'Prototypes/Songs/Sharing and print',
  parameters: {
    ...songsPreview.parameters,
    docs: {
      description: {
        component:
          'Check what a guest can open, send a copy for review or prepare the guitarist’s part. Guest links, permissions and contributions stay in this preview. Downloads use the sample music, and the print button opens the browser’s print dialog.',
      },
    },
  },
  render: () => <Library screen="share" />,
});

export const GuestLink = meta.story({});

export const MobileGuest = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  render: () => <Library screen="share" mode="guest" packet />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = fr.SongsAccess;
    await userEvent.click(canvas.getByRole('button', { name: labels.open_link }));
    const page = within(canvasElement.ownerDocument.body);
    const dialog = await page.findByRole('dialog', { name: labels.guest_view });
    await expect(dialog).toHaveTextContent(fr.SongsLibrary.morning);
    await expect(dialog).not.toHaveTextContent(fr.SongsLibrary.take);
    await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
  },
});

export const RevokedLink = meta.story({
  async play({ canvas, canvasElement, globals, userEvent }) {
    const labels = globals.locale === 'fr' ? fr.SongsAccess : en.SongsAccess;
    await userEvent.click(canvas.getByRole('button', { name: labels.create_link }));
    await userEvent.click(canvas.getByRole('button', { name: labels.revoke }));
    await userEvent.click(canvas.getByRole('button', { name: labels.open_link }));
    const page = within(canvasElement.ownerDocument.body);
    const dialog = await page.findByRole('dialog', { name: labels.denied });
    await expect(dialog).toHaveTextContent(labels.denied_description);
    await expect(within(dialog).queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  },
});

export const ContributeCopy = meta.story({
  render: () => <Library screen="share" library="personal" mode="contribute" />,
  async play({ canvas, globals, userEvent }) {
    const messages = globals.locale === 'fr' ? fr : en;
    const take = canvas.getByRole('checkbox', {
      name: (label) => label.includes(messages.SongsLibrary.demo),
    });
    await expect(take).not.toBeChecked();
    await userEvent.click(take);
    await expect(take).toBeChecked();
    await expect(canvas.getByRole('button', { name: messages.SongsAccess.submit })).toBeEnabled();
  },
});

export const RestrictedSong = meta.story({
  render: () => <Library screen="share" restricted />,
  async play({ canvas, globals }) {
    const labels = globals.locale === 'fr' ? fr.SongsAccess : en.SongsAccess;
    await expect(canvas.getByText(labels.restricted)).toBeVisible();
    await expect(canvas.getByRole('button', { name: labels.create_link })).toBeDisabled();
  },
});

export const TeamPermissions = meta.story({
  render: () => <Library screen="team" />,
  async play({ canvas, globals, userEvent }) {
    const labels = globals.locale === 'fr' ? fr.SongsAccess : en.SongsAccess;
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: labels.role }), 'viewer');
    const printing = canvas.getByRole('switch', { name: labels.print });
    await expect(printing).not.toBeChecked();
    await userEvent.click(printing);
    await expect(printing).toBeChecked();
    await expect(canvas.getByRole('switch', { name: labels.download })).not.toBeChecked();
  },
});

export const GuitarPart = meta.story({
  render: () => <Library screen="print" guitar />,
  async play({ canvas, globals }) {
    const labels = globals.locale === 'fr' ? fr.SongsAccess : en.SongsAccess;
    const capo = labels.capo.replace('{shapes}', 'G').replace('{capo}', '2').replace('{key}', 'A');
    await expect(canvas.getByRole('article')).toHaveTextContent(capo);
  },
});

export const SetPacket = meta.story({
  render: () => <Library screen="print" packet />,
});

export const ChordProExport = meta.story({
  render: () => <Library screen="print" />,
  async play({ canvas, globals, userEvent }) {
    const labels = globals.locale === 'fr' ? fr.SongsAccess : en.SongsAccess;
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: labels.format }),
      'chordpro',
    );
    await expect(canvas.getByRole('link', { name: labels.download_chart })).toHaveAttribute(
      'download',
      expect.stringMatching(/\.cho$/u),
    );
  },
});

export const SubmittedCopy = meta.story({
  render: () => <Library screen="share" library="personal" mode="contribute" />,
  async play({ canvas, canvasElement, globals, userEvent }) {
    const { SongsAccess: access, SongsLibrary: t } = globals.locale === 'fr' ? fr : en;
    await userEvent.click(canvas.getByRole('checkbox', { name: (name) => name.includes(t.demo) }));
    await userEvent.click(canvas.getByRole('button', { name: access.submit }));
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.includes(t.switch_library) }),
    );
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole('menuitem', { name: t.chapel }),
    );
    await userEvent.click(canvas.getByText(t.submitted));
    await expect(canvas.getByText(t.review_info)).toBeVisible();
    await expect(canvas.queryByText(t.take, { exact: false })).not.toBeInTheDocument();
    await expect(canvas.queryByRole('combobox', { name: t.recording })).not.toBeInTheDocument();
  },
});
