import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { Library } from './Library';
import en from './locales/en.json';
import fr from './locales/fr.json';
import { songsPreview } from './Story';

const meta = preview.meta({
  ...songsPreview,
  tags: ['fictional'],
  title: 'Prototypes/Songs/Rehearsal',
  parameters: {
    ...songsPreview.parameters,
    docs: {
      description: {
        component:
          'Compare the library, a single Friday performance and a guitarist’s personal chart. Playback, metronome and screen wake are visual simulations.',
      },
    },
  },
  render: () => <Library screen="song" />,
});

export const Chart = meta.story({});
export const Setlists = meta.story({ render: () => <Library screen="sets" /> });
export const Friday = meta.story({ render: () => <Library screen="order" /> });
export const TransposeFriday = meta.story({
  render: () => <Library screen="order" />,
  async play({ canvas, canvasElement, globals, userEvent }) {
    const t = (globals.locale === 'fr' ? fr : en).SongsLibrary;
    await userEvent.click(
      canvas.getByRole('button', {
        name: (name) => name.startsWith(t.configure) && name.includes(t.morning),
      }),
    );
    const dialog = within(await within(canvasElement.ownerDocument.body).findByRole('dialog'));
    await userEvent.selectOptions(dialog.getByRole('combobox', { name: t.concert }), 'A');
    await userEvent.click(dialog.getByRole('button', { name: t.save_set }));
    await userEvent.click(canvas.getByText(t.morning));
    await expect(canvas.getAllByText('E/G♯')[0]).toBeVisible();
    await expect(canvas.getAllByText('F♯m7')[0]).toBeVisible();
  },
});
export const Guitarist = meta.story({
  render: () => <Library screen="song" guitar inSet />,
  async play({ canvas }) {
    await expect(canvas.getAllByText('D/F♯')[0]).toBeVisible();
    await expect(canvas.getAllByText('Em7')[0]).toBeVisible();
  },
});
export const PassageLoop = meta.story({
  render: () => <Library screen="song" practice />,
  async play({ canvas, globals, userEvent }) {
    const t = (globals.locale === 'fr' ? fr : en).SongsLibrary;
    await userEvent.click(canvas.getByRole('button', { name: t.start_loop }));
    await userEvent.click(canvas.getByRole('button', { name: t.play }));
    const slider = canvas.getByRole('slider', { name: t.seek });
    slider.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    await userEvent.click(canvas.getByRole('button', { name: t.pause }));
    await userEvent.click(canvas.getByRole('button', { name: t.end_loop }));
    await expect(canvas.getByText(/0:42/u, { selector: 'button' })).toBeVisible();
  },
});
export const Stage = meta.story({
  globals: { theme: 'stage' },
  render: () => <Library screen="stage" inSet raised />,
  async play({ canvas, globals, userEvent }) {
    const t = (globals.locale === 'fr' ? fr : en).SongsLibrary;
    await userEvent.keyboard('{ArrowRight}');
    await expect(canvas.getByRole('heading', { name: t.chorus })).toBeVisible();
    await userEvent.keyboard('{ArrowLeft}');
    await expect(canvas.getByRole('heading', { name: t.verse })).toBeVisible();
  },
});
export const MobileStage = meta.story({
  globals: { theme: 'stage', locale: 'fr', viewport: { value: 'mobile' } },
  render: () => <Library screen="stage" inSet guitar />,
  async play({ canvas, canvasElement, userEvent }) {
    await userEvent.click(canvas.getByRole('button', { name: fr.SongsLibrary.next }));
    await expect(canvas.getByText(fr.SongsLibrary.note_sample)).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

export const SetReadiness = meta.story({
  render: () => <Library library="choir" screen="order" />,
});

export const PinnedRevision = meta.story({
  render: () => <Library screen="edit" />,
  globals: { viewport: { value: 'desktop' } },
  async play({ canvas, canvasElement, globals, userEvent }) {
    const { SongsLibrary: t, SongsEditor: editor } = globals.locale === 'fr' ? fr : en;
    await userEvent.click(canvas.getByRole('button', { name: editor.publish }));
    const body = within(canvasElement.ownerDocument.body);
    const publish = within(await body.findByRole('dialog'));
    await userEvent.click(publish.getByRole('button', { name: editor.publish }));
    await userEvent.click(canvas.getByRole('button', { name: t.friday }));
    await expect(canvas.getByText(t.update)).toBeVisible();
    await userEvent.click(
      canvas.getByRole('button', {
        name: (name) => name.startsWith(t.configure) && name.includes(t.morning),
      }),
    );
    const set = within(await body.findByRole('dialog'));
    await expect(set.getByRole('combobox', { name: t.revision })).toHaveValue('2');
    await expect(set.getByRole('combobox', { name: t.concert })).toHaveValue('G');
  },
});

export const PersonalCapo = meta.story({
  render: () => <Library screen="song" inSet raised />,
  async play({ canvas, canvasElement, globals, userEvent }) {
    const t = (globals.locale === 'fr' ? fr : en).SongsLibrary;
    await userEvent.click(canvas.getByRole('button', { name: t.my_part }));
    const settings = within(await within(canvasElement.ownerDocument.body).findByRole('dialog'));
    await userEvent.selectOptions(settings.getByRole('combobox', { name: t.instrument }), 'guitar');
    await userEvent.selectOptions(settings.getByRole('combobox', { name: t.capo }), '2');
    await expect(settings.getByRole('combobox', { name: t.shapes })).toHaveValue('G');
    await expect(canvas.getAllByText('D/F♯')[0]).toBeVisible();
  },
});

export const Metronome = meta.story({
  render: () => <Library screen="song" inSet />,
  globals: { viewport: { value: 'tablet' } },
  async play({ canvas, canvasElement, globals, userEvent }) {
    const t = (globals.locale === 'fr' ? fr : en).SongsLibrary;
    await userEvent.click(canvas.getByRole('button', { name: t.metronome }));
    const settings = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', { name: t.metronome }),
    );
    await expect(settings.getByRole('slider', { name: t.tempo })).toHaveAttribute(
      'aria-valuenow',
      '84',
    );
    await expect(settings.getByRole('switch', { name: t.count_in })).toBeChecked();
  },
});
