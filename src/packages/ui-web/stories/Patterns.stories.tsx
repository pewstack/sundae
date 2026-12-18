import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { ServiceForm } from './Controls';
import { storyMessages } from './messages';
import { OrderOfService, ServingTeam } from './Patterns';

const meta = preview.meta({
  title: 'Patterns/Services',
  tags: ['fictional'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Pair an accordion with a timeline when sections can expand independently. The team filter narrows the rows while the progress ring counts all roles. Use one primary action on the settings form and keep errors beside the field that needs attention.`,
      },
    },
  },
});

export const ServiceTimeline = meta.story({ render: () => <OrderOfService /> });

export const TeamResponses = meta.story({
  render: () => <ServingTeam />,
  async play({ canvas, canvasElement, globals, userEvent }) {
    const trigger = canvas.getByRole('button');
    await userEvent.click(trigger);
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu');
    const labels = storyMessages(globals.locale).Stories;
    const all = within(menu).getByRole('menuitemradio', { name: labels.all });
    const accepted = within(menu).getByRole('menuitemradio', { name: labels.accepted });
    await expect(all).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(accepted);
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3);
  },
});

export const SettingsForm = meta.story({ render: () => <ServiceForm /> });

export const InvalidSubmission = meta.story({
  render: () => <ServiceForm />,
  parameters: {
    docs: {
      description: {
        story:
          'Clear the service name and press Enter. Field links the hint and the error to the input. Return focus to the first invalid field, keep the other values and clear the error when the name changes.',
      },
    },
  },
  async play({ canvas, globals, userEvent }) {
    const labels = storyMessages(globals.locale).Stories;
    const title = canvas.getByRole('textbox', { name: labels.title });
    await userEvent.clear(title);
    await userEvent.keyboard('{Enter}');
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(title).toHaveAccessibleDescription(`${labels.title_hint} ${labels.title_error}`);
    await expect(title).toHaveFocus();
  },
});
