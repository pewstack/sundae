import preview from '@sundae/storybook/preview';
import { DirectorySearch, NotesField, VenueField } from './Controls';

const meta = preview.meta({
  parameters: {
    docs: {
      description: {
        component: `Give each control one visible label. Field connects its hint and error to one child that forwards \`id\`, \`aria-describedby\` and \`aria-invalid\` to the focusable element. Put extra description IDs on Field. Use NativeSelect for a short list of choices, Textarea for notes and Input for a single value.

Keep validation in the form. On failure focus the first invalid field and explain how to correct it. Show constraints before submission when possible.`,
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
