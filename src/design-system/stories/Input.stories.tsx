import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';

function ServiceName(props: React.ComponentProps<typeof Input>) {
  const t = useTranslations('Stories');
  const invalid = props['aria-invalid'];
  return (
    <Field
      className="max-w-md"
      label={t('title')}
      description={t('title_hint')}
      error={invalid ? t('title_error') : undefined}
    >
      <Input defaultValue={invalid ? '' : t('service')} {...props} />
    </Field>
  );
}

const meta = preview.meta({
  parameters: {
    controls: { include: ['disabled', 'readOnly', 'required'] },
    docs: {
      description: {
        component: `Use a native type for email, dates, times and numbers. Include a visible label even when you provide a placeholder. A hint explains where the value goes. An error explains how to fix it.

Use read-only for a value people can select and submit. Disable an input only when unavailable.`,
      },
    },
  },
  title: 'Components/Forms/Input',
  component: Input,
  args: { disabled: false, readOnly: false, required: true },
  render: ServiceName,
});

export const WithHint = meta.story({});
export const Invalid = meta.story({ args: { 'aria-invalid': true } });
export const Disabled = meta.story({ args: { disabled: true } });
export const ReadOnly = meta.story({ args: { readOnly: true } });
