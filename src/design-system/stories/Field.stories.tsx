import preview from '@sundae/storybook/preview';
import { DirectorySearch, NotesField, VenueField } from './Controls';

const meta = preview.meta({
  parameters: {
    docs: {
      description: {
        component: `Give each field a visible label. Field connects its hint and error to one child that forwards \`id\`, \`aria-describedby\` and \`aria-invalid\` to the focusable control.`,
      },
    },
  },
  title: 'Components/Forms/Field',
  args: { disabled: false, required: false },
});

export const NativeSelect = meta.story({ render: (props) => <VenueField {...props} /> });
export const Textarea = meta.story({ render: (props) => <NotesField {...props} /> });

/** Use SearchField in a compact toolbar. Pass a localized label and keep the query in the parent. */
export const SearchField = meta.story({
  render: () => <DirectorySearch />,
  parameters: { controls: { disable: true } },
});
