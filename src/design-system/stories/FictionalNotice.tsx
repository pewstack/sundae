import { Badge } from '@sundae/design-system/components/badge';
import { useTranslations } from 'next-intl';

export function FictionalNotice() {
  const t = useTranslations('Stories');
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border pb-3 text-caption leading-4.5 text-muted-foreground print:hidden">
      <Badge variant="warning" className="leading-4">
        {t('fictional')}
      </Badge>
      {t('fictional_hint')}
    </div>
  );
}
