import { Alert } from '@sundae/design-system/components/alert';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';

const messages = {
  info: 'rehearsal',
  success: 'confirmed',
  warning: 'need_reply',
  destructive: 'overlap',
} as const;

function ServiceAlert(props: React.ComponentProps<typeof Alert>) {
  const t = useTranslations('Stories');
  return <Alert {...props}>{t(messages[props.variant ?? 'info'])}</Alert>;
}

const meta = preview.meta({
  parameters: {
    docs: {
      description: {
        component: `Keep information that changes a decision beside the affected task. Use info for context, success for a completed action and warning when someone can still proceed. A destructive alert interrupts with the error and a correction. For a single invalid input use Field. A toast fits a short acknowledgment that can disappear.`,
      },
    },
  },
  title: 'Components/Feedback/Alert',
  component: Alert,
  args: { variant: 'info' },
  argTypes: { variant: { control: 'inline-radio', options: Object.keys(messages) } },
  render: ServiceAlert,
});

export const Information = meta.story({});
export const Success = meta.story({ args: { variant: 'success' } });
export const Warning = meta.story({ args: { variant: 'warning' } });
export const Destructive = meta.story({ args: { variant: 'destructive' } });
