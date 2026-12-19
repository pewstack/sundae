import { Progress } from '@sundae/design-system/components/progress';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';

function TeamProgress(props: Pick<React.ComponentProps<typeof Progress>, 'value' | 'variant'>) {
  const t = useTranslations('Stories');
  return (
    <div className="flex max-w-md items-center gap-3 text-label">
      <Progress {...props} aria-label={t('accepted')} />
      <span data-numeric>{t('percent', { value: props.value })}</span>
    </div>
  );
}

const meta = preview.meta({
  parameters: {
    docs: {
      description: {
        component: `Use a bar when a task has a known total. Use a ring beside a visible count in compact headings. Give both a translated label and pass the actual maximum for counts. Keep the number visible so people can read an exact value. Use a loading message for unknown durations.`,
      },
    },
  },
  title: 'Components/Feedback/Progress',
  component: TeamProgress,
  args: { value: 60, variant: 'bar' },
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 100 } },
    variant: { control: 'radio', options: ['bar', 'ring'] },
  },
});

export const Bar = meta.story({});
export const Ring = meta.story({ args: { variant: 'ring' } });
export const Complete = meta.story({ args: { value: 100 } });
