import { Badge } from '@sundae/design-system/components/badge';
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@sundae/design-system/components/card';
import { Status } from '@sundae/design-system/components/status';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';

function ServiceSummary() {
  const t = useTranslations('Stories');
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('service')}</CardTitle>
        <CardDescription>{t('hall')}</CardDescription>
        <CardAction>
          <Badge variant="published">{t('published')}</Badge>
        </CardAction>
      </CardHeader>
      <div className="flex flex-wrap gap-2">
        <Badge variant="secondary">{t('leader')}</Badge>
        <Badge variant="outline">{t('guitar')}</Badge>
        <Badge>{t('keys')}</Badge>
      </div>
    </Card>
  );
}

function Responses() {
  const t = useTranslations('Stories');
  return (
    <div className="flex flex-wrap gap-4">
      <Status variant="success">{t('accepted')}</Status>
      <Status variant="warning">{t('waiting')}</Status>
      <Status variant="destructive">{t('declined')}</Status>
      <Status>{t('open')}</Status>
    </div>
  );
}

const meta = preview.meta({
  title: 'Components/Data display/Cards and status',
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Keep sections flat. Put a trailing control in CardAction and a section heading in CardTitle. Use Badge for metadata such as a key or role. Reserve its published variant for publication. Use Status for responses that need a recognizable icon and translated label.

Use ItemGroup for a list of people, Timeline for a sequence and [Table](?path=/docs/components-data-display-table--docs) for comparing columns.`,
      },
    },
  },
});

export const CardAndBadges = meta.story({ render: ServiceSummary });
export const ResponseStatus = meta.story({ render: Responses });
