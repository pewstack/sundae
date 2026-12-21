import { Progress } from '@sundae/design-system/components/progress';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { usage } from './usage';

function TeamProgress(props: Pick<React.ComponentProps<typeof Progress>, 'value' | 'variant'>) {
  const t = useTranslations('Stories');
  return (
    <div className="flex max-w-md items-center gap-3 text-label">
      {t('accepted')}
      <Progress {...props} aria-label={t('accepted')} />
      <span data-numeric>{t('percent', { value: props.value })}</span>
    </div>
  );
}

function AttendanceCounts() {
  const t = useTranslations('Stories');
  const rooms = [
    { name: t('hall'), count: 18, total: 24 },
    { name: t('chapel'), count: 12, total: 12 },
  ];
  return (
    <div className="flex flex-wrap gap-6">
      {rooms.map(({ name, count, total }) => (
        <div key={name} className="grid gap-1">
          <span className="text-label">{name}</span>
          <div className="flex items-center gap-2 text-body-sm">
            <Progress variant="ring" value={count} max={total} aria-label={name} />
            <span data-numeric>{t('progress_count', { count, total })}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

const meta = preview.meta({
  title: 'Components/Feedback/Progress',
  component: TeamProgress,
  args: { value: 60, variant: 'bar' },
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 100 } },
    variant: { control: 'inline-radio', options: ['bar', 'ring'] },
  },
  parameters: {
    controls: { include: ['value', 'variant'] },
    docs: {
      description: {
        component:
          'Use progress for a known total. Give the indicator an accessible name and show the exact value beside it.',
      },
    },
  },
});

export const Playground = meta.story({
  parameters: usage(`import { Progress } from '@sundae/design-system/components/progress';

const value = 60;

<div className="flex items-center gap-3">
  {t('accepted')}
  <Progress value={value} aria-label={t('accepted')} />
  <span data-numeric>{t('percent', { value })}</span>
</div>;`),
});

/** Pass the actual count and total as `value` and `max`. */
export const CompactCounts = meta.story({
  parameters: { controls: { disable: true } },
  render: AttendanceCounts,
});
