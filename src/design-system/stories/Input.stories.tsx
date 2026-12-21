import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { usage } from './usage';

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

function InputComparison() {
  const t = useTranslations('Stories');
  return (
    <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <Field label={t('input_disabled')}>
        <Input disabled defaultValue={t('service')} />
      </Field>
      <Field label={t('input_read_only')}>
        <Input readOnly defaultValue={t('service')} />
      </Field>
    </div>
  );
}

const meta = preview.meta({
  title: 'Components/Forms/Input',
  component: Input,
  args: { disabled: false, readOnly: false, required: true },
  render: ServiceName,
  parameters: {
    controls: { include: ['disabled', 'readOnly', 'required'] },
    docs: {
      description: {
        component:
          'Give each input a visible label. Use Field to connect the hint and any validation error to the input.',
      },
    },
  },
});

export const Playground = meta.story({
  parameters: usage(`import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';

<Field label={t('title')} description={t('title_hint')}>
  <Input name="title" defaultValue={t('service')} required />
</Field>;`),
});

export const Invalid = meta.story({ args: { 'aria-invalid': true } });

/** A read-only value can still be focused, copied and submitted. A disabled input is skipped. */
export const DisabledAndReadOnly = meta.story({
  parameters: { controls: { disable: true } },
  render: InputComparison,
});
