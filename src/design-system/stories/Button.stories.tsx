import { Button } from '@sundae/design-system/components/button';
import preview from '@sundae/storybook/preview';
import { MonitorPlayIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { expect } from 'storybook/test';

function ButtonExample(props: React.ComponentProps<typeof Button>) {
  const t = useTranslations('Stories');
  const actions = {
    stage: { label: t('stage'), icon: MonitorPlayIcon },
    destructive: { label: t('remove'), icon: Trash2Icon },
    default: { label: t('save'), icon: SaveIcon },
  };
  const variant = props.variant === 'destructive-ghost' ? 'destructive' : props.variant;
  const action = variant === 'stage' || variant === 'destructive' ? variant : 'default';
  const { label: actionLabel, icon: Icon } = actions[action];
  const label = props.loading ? t('saving') : actionLabel;
  return (
    <Button {...props} aria-label={props.size === 'icon' ? label : undefined}>
      {!props.loading && <Icon aria-hidden="true" />}
      {props.size !== 'icon' && label}
    </Button>
  );
}

const meta = preview.meta({
  title: 'Components/Actions/Button',
  component: Button,
  args: { variant: 'default', size: 'default', disabled: false, loading: false },
  argTypes: {
    variant: {
      control: 'select',
      options: [
        'default',
        'secondary',
        'outline',
        'ghost',
        'link',
        'destructive',
        'destructive-ghost',
        'stage',
      ],
    },
    size: { control: 'inline-radio', options: ['sm', 'default', 'lg', 'icon'] },
  },
  render: ButtonExample,
  parameters: {
    controls: { include: ['variant', 'size', 'disabled', 'loading'] },
    docs: {
      description: {
        component: `Give each task one primary verb. Use secondary for a related action, outline for Cancel and ghost for a labeled utility. Use destructive-ghost to open a confirmation and destructive to confirm a consequential change. Reserve the evergreen pill for entering Stage mode.

Buttons default to \`type="button"\`. Set \`type="submit"\` explicitly. Loading blocks repeat submissions and keeps an accessible name. Name icon-only buttons. For navigation, wrap one link with \`asChild\` to preserve link semantics. A link variant alone still renders a button.`,
      },
    },
  },
});

export const Primary = meta.story({});
export const Secondary = meta.story({ args: { variant: 'secondary' } });
export const Outline = meta.story({ args: { variant: 'outline' } });
export const Destructive = meta.story({ args: { variant: 'destructive' } });
export const DestructiveGhost = meta.story({ args: { variant: 'destructive-ghost' } });
export const Link = meta.story({ args: { variant: 'link' } });
export const Icon = meta.story({ args: { variant: 'ghost', size: 'icon' } });
export const StageMode = meta.story({ args: { variant: 'stage' } });
export const Disabled = meta.story({ args: { disabled: true } });
export const Loading = meta.story({
  args: { loading: true },
  async play({ canvas }) {
    const button = canvas.getByRole('button');
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute('aria-busy', 'true');
  },
});
