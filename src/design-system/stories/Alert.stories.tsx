import { Alert, AlertTitle } from '@sundae/design-system/components/alert';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { usage } from './usage';

const messages = {
  info: 'rehearsal',
  success: 'confirmed',
  warning: 'need_reply',
  destructive: 'overlap',
} as const;

const tones = [
  ['info', 'color_info'],
  ['success', 'color_success'],
  ['warning', 'color_warning'],
  ['destructive', 'alert_destructive'],
] as const;

function ServiceAlert(props: React.ComponentProps<typeof Alert>) {
  const t = useTranslations('Stories');
  return <Alert {...props}>{t(messages[props.variant ?? 'info'])}</Alert>;
}

function AlertTones() {
  const t = useTranslations('Stories');
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {tones.map(([variant, title]) => (
        <Alert key={variant} variant={variant}>
          <AlertTitle>{t(title)}</AlertTitle>
          {t(messages[variant])}
        </Alert>
      ))}
    </div>
  );
}

const meta = preview.meta({
  title: 'Components/Feedback/Alert',
  component: Alert,
  args: { variant: 'info' },
  argTypes: { variant: { control: 'inline-radio', options: Object.keys(messages) } },
  render: ServiceAlert,
  parameters: {
    controls: { include: ['variant'] },
    docs: {
      description: {
        component:
          'Place an alert beside the affected task. Use a warning when people can proceed and a destructive alert when they need to fix an error.',
      },
    },
  },
});

export const Playground = meta.story({
  parameters: usage(`import { Alert } from '@sundae/design-system/components/alert';

<Alert variant="info">{t('rehearsal')}</Alert>;`),
});

export const Tones = meta.story({
  parameters: { controls: { disable: true } },
  render: AlertTones,
});
