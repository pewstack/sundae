import { Badge } from '@sundae/design-system/components/badge';
import { Card, CardTitle } from '@sundae/design-system/components/card';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { Directory } from './Directory';
import { ServingTeam } from './Patterns';

function SundayDashboard(props: {
  mode?: 'check-in' | 'loading' | 'error';
  initialSearch?: string;
}) {
  const t = useTranslations('Stories');
  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <p className="text-label text-subtle-foreground">{t('organization')}</p>
        <h1 className="text-heading-1 wrap-anywhere">{t('dashboard')}</h1>
      </header>
      <Card className="gap-1 rounded-md bg-accent p-3 text-accent-foreground">
        <CardTitle className="text-label">{t('next_service')}</CardTitle>
        <div className="flex flex-wrap items-center gap-3">
          <strong className="text-heading-3">{t('service')}</strong>
          <Badge variant="published">{t('published')}</Badge>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm">
          <time dateTime="2026-12-20">{t('date_label')}</time>
          <span data-numeric>{t('service_time')}</span>
          <span>{t('hall')}</span>
        </div>
      </Card>
      <div className="grid gap-5 sm:grid-cols-2">
        <Directory {...props} />
        <ServingTeam />
      </div>
    </div>
  );
}

const meta = preview.meta({
  title: 'Templates/Dashboard',
  tags: ['fictional'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          'At the welcome desk, keep the next service visible while volunteers check people in. A directory failure affects one section and leaves the serving team available.',
      },
    },
  },
});

export const Sunday = meta.story({
  render: () => <SundayDashboard mode="check-in" />,
});
export const Loading = meta.story({
  tags: ['visual'],
  render: () => <SundayDashboard mode="loading" />,
});
export const EmptySearch = meta.story({
  tags: ['visual'],
  globals: { viewport: { value: 'mobile' } },
  render: () => <SundayDashboard initialSearch="Alex" />,
});
export const DirectoryError = meta.story({
  tags: ['visual'],
  globals: { theme: 'stage', viewport: { value: 'tablet' } },
  render: () => <SundayDashboard mode="error" />,
});
