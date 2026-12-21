import preview from '@sundae/storybook/preview';
import { expect } from 'storybook/test';
import { AudienceChoice, Publication, Reminder, VolumeControl } from './Controls';
import { usage } from './usage';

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

export const Checkbox = meta.story({
  render: (props) => <Reminder {...props} />,
  parameters: usage(`import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Label } from '@sundae/design-system/components/label';

<Label>
  <Checkbox name="reminder" defaultChecked />
  {t('reminder')}
</Label>;`),
});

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
