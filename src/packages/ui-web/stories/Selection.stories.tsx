import preview from '@sundae/storybook/preview';
import { expect } from 'storybook/test';
import { AudienceChoice, Publication, Reminder, VolumeControl } from './Controls';

const meta = preview.meta({
  title: 'Components/Forms/Selection',
  args: { disabled: false },
  parameters: {
    docs: {
      description: {
        component:
          'Use a checkbox for form choices and a switch for an immediate setting. A mixed checkbox represents a partially selected group. Name each radio group and wrap every option in a clickable Label. Give the slider a translated name, display the current value and pass a single-element value array.',
      },
    },
  },
});

export const CheckboxWithLabel = meta.story({ render: (props) => <Reminder {...props} /> });
export const Indeterminate = meta.story({
  render: (props) => <Reminder {...props} defaultChecked="indeterminate" />,
});
export const CalendarSwitch = meta.story({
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
