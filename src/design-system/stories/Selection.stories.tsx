import preview from '@sundae/storybook/preview';
import { expect } from 'storybook/test';
import { AudienceChoice, Publication, Reminder, VolumeControl } from './Controls';

const meta = preview.meta({
  title: 'Components/Forms/Selection controls',
  args: { disabled: false },
  parameters: {
    docs: {
      description: {
        component: `Use a checkbox for a form choice, a switch for an immediate change and a radio group for mutually exclusive options. See [row selection](?path=/story/components-data-display-table--row-selection) for a mixed checkbox.`,
      },
    },
  },
});

export const Checkbox = meta.story({ render: (props) => <Reminder {...props} /> });
export const Switch = meta.story({
  render: (props) => <Publication {...props} />,
  async play({ canvas, userEvent }) {
    const control = canvas.getByRole('switch');
    await userEvent.click(control);
    await expect(control).toBeChecked();
    await userEvent.keyboard(' ');
    await expect(control).not.toBeChecked();
  },
});

export const RadioGroup = meta.story({ render: (props) => <AudienceChoice {...props} /> });
export const Slider = meta.story({ render: (props) => <VolumeControl {...props} /> });
