import { Button } from '@sundae/design-system/components/button';
import preview from '@sundae/storybook/preview';
import { MonitorPlayIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { expect } from 'storybook/test';
import { storyMessages } from './messages';
import { usage } from './usage';

const variants = [
  { variant: 'default', caption: 'button_default' },
  { variant: 'secondary', caption: 'button_secondary' },
  { variant: 'outline', caption: 'button_outline' },
  { variant: 'ghost', caption: 'button_ghost' },
  { variant: 'link', caption: 'button_link' },
  { variant: 'destructive', caption: 'button_destructive' },
  { variant: 'destructive-ghost', caption: 'button_destructive_ghost' },
  { variant: 'stage', caption: 'button_stage' },
] as const;

const sizes = [
  { size: 'sm', caption: 'button_small' },
  { size: 'default', caption: 'button_default' },
  { size: 'lg', caption: 'button_large' },
  { size: 'icon', caption: 'button_icon' },
] as const;

const states = [
  { disabled: true, caption: 'button_disabled' },
  { loading: true, caption: 'button_loading' },
] as const;

function ButtonExample(props: React.ComponentProps<typeof Button>) {
  const t = useTranslations('Stories');
  const actions = {
    stage: { label: props.loading ? t('opening_stage') : t('stage'), icon: MonitorPlayIcon },
    destructive: { label: props.loading ? t('removing') : t('remove'), icon: Trash2Icon },
    default: { label: props.loading ? t('saving') : t('save'), icon: SaveIcon },
  };
  const variant = props.variant === 'destructive-ghost' ? 'destructive' : props.variant;
  const action = variant === 'stage' || variant === 'destructive' ? variant : 'default';
  const { label, icon: Icon } = actions[action];
  return (
    <Button {...props} aria-label={props.size === 'icon' ? label : undefined}>
      {!props.loading && <Icon aria-hidden="true" />}
      {props.size !== 'icon' && label}
    </Button>
  );
}

function ButtonComparison(props: { examples: typeof variants | typeof sizes | typeof states }) {
  const t = useTranslations('Stories');
  return (
    <div className="grid max-w-2xl grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4">
      {props.examples.map(({ caption, ...button }) => (
        <figure key={caption} className="grid items-center justify-items-start gap-2">
          <figcaption className="text-caption text-muted-foreground">{t(caption)}</figcaption>
          <ButtonExample {...button} />
        </figure>
      ))}
    </div>
  );
}

const meta = preview.meta({
  title: 'Components/Actions/Button',
  component: Button,
  args: { variant: 'default', size: 'default', disabled: false, loading: false },
  argTypes: {
    variant: { control: 'select', options: variants.map((item) => item.variant) },
    size: { control: 'inline-radio', options: sizes.map((item) => item.size) },
  },
  render: ButtonExample,
  parameters: {
    controls: { include: ['variant', 'size', 'disabled', 'loading'] },
    docs: {
      description: {
        component:
          'Use one primary action per task. Set `type="submit"` for form submissions and give icon-only buttons an accessible name.',
      },
    },
  },
});

export const Playground = meta.story({
  parameters: usage(`import { Button } from '@sundae/design-system/components/button';
import { SaveIcon } from 'lucide-react';

<Button type="submit">
  <SaveIcon aria-hidden="true" />
  {t('save')}
</Button>;`),
});

/** Use `destructive-ghost` to open a confirmation and `destructive` to confirm it. Reserve `stage` for entering Stage mode. */
export const Variants = meta.story({
  parameters: { controls: { disable: true } },
  render: () => <ButtonComparison examples={variants} />,
});

export const Sizes = meta.story({
  parameters: { controls: { disable: true } },
  render: () => <ButtonComparison examples={sizes} />,
});

export const States = meta.story({
  parameters: { controls: { disable: true } },
  render: () => <ButtonComparison examples={states} />,
  async play({ canvas }) {
    const button = canvas.getByRole('button', { name: storyMessages().Stories.saving });
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute('aria-busy', 'true');
  },
});
