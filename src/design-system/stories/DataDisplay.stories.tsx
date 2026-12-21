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
import { usage } from './usage';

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
  title: 'Components/Data display/Card, badge and status',
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Use badges for metadata such as roles and publication. Use Status for responses that need both an icon and a label.`,
      },
    },
  },
});

export const CardAndBadges = meta.story({
  parameters: usage(`import { Badge } from '@sundae/design-system/components/badge';
import { Card, CardAction, CardHeader, CardTitle } from '@sundae/design-system/components/card';

<Card>
  <CardHeader>
    <CardTitle>{t('service')}</CardTitle>
    <CardAction>
      <Badge variant="published">{t('published')}</Badge>
    </CardAction>
  </CardHeader>
</Card>;`),
  render: ServiceSummary,
});
export const ResponseStatus = meta.story({ render: Responses });
