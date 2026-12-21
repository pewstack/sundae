import preview from '@sundae/storybook/preview';
import { DirectorySearch, NotesField, VenueField } from './Controls';
import { usage } from './usage';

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

export const NativeSelect = meta.story({
  render: (props) => <VenueField {...props} />,
  parameters: usage(`import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';

<Field label={t('venue')}>
  <NativeSelect name="venue">
    <NativeSelectOption value="hall">{t('hall')}</NativeSelectOption>
    <NativeSelectOption value="chapel">{t('chapel')}</NativeSelectOption>
  </NativeSelect>
</Field>;`),
});

export const Textarea = meta.story({ render: (props) => <NotesField {...props} /> });

/** Use SearchField in a compact toolbar. Pass a localized label and keep the query in the parent. */
export const SearchField = meta.story({
  render: () => <DirectorySearch />,
  parameters: { controls: { disable: true } },
});
