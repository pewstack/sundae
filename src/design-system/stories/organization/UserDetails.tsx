import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@sundae/design-system/components/accordion';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { cn } from '@sundae/design-system/lib/utils';
import { KeyRoundIcon, ShieldCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { DetailsProps } from './members';
import {
  ApiKey,
  ChangeRole,
  ChurchList,
  EditProfile,
  Facts,
  EditAvatar,
  Revoke,
  RoleBadge,
} from './UserDetailsControls';

const heading = 'text-heading-3 text-heading';
const row = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-2';

function ChurchesTitle(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  return (
    <h2 className={cn(heading, 'flex items-center gap-2')}>
      {t('churches')}
      <Badge variant="secondary">{props.member.churches.length}</Badge>
    </h2>
  );
}

function KeySummary(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  return (
    <Accordion type="single" collapsible className="min-w-0 flex-1 basis-44">
      <AccordionItem value="keys">
        <AccordionTrigger className="w-fit gap-2 text-subtle-foreground">
          <KeyRoundIcon className="size-4" aria-hidden="true" />
          {t('keys')}
          <Badge variant="secondary">{Number(props.member.hasKey)}</Badge>
        </AccordionTrigger>
        <AccordionContent>
          <ApiKey {...props} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

function AccessFooter(props: DetailsProps) {
  return (
    <div className={cn(row, 'border-t border-border pt-3')}>
      <KeySummary {...props} />
      <Revoke {...props} />
    </div>
  );
}

export function UserDetails(props: DetailsProps) {
  const t = useTranslations('UserDetails');
  if (props.member.removed) {
    return (
      <div className="grid justify-items-start gap-3">
        <output>{t('revoked', { name: props.member.name })}</output>
        <Button
          onClick={() => {
            props.update({ removed: false });
          }}
        >
          {t('restore')}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 @min-[660px]:grid-cols-[clamp(16rem,32%,24rem)_minmax(0,1fr)]">
      <div className="grid grid-cols-1 content-start gap-5 border-b border-border p-5 @min-[660px]:border-e @min-[660px]:border-b-0 @min-[660px]:py-6 @min-[960px]:px-6">
        <div className="grid justify-items-center gap-2 text-center">
          <EditAvatar {...props} />
          <h1 className="text-heading-2 wrap-anywhere text-heading">{props.member.name}</h1>
          <p className="text-body-sm wrap-anywhere text-subtle-foreground">{props.member.title}</p>
          <RoleBadge role={props.member.role} />
        </div>
        <div className="border-t border-border pt-5">
          <Facts {...props} />
        </div>
        <EditProfile {...props} />
      </div>
      <div className="grid grid-cols-1 content-start gap-5 p-5 @min-[660px]:p-6 @min-[960px]:px-8">
        <section>
          <h2 className={heading}>{t('role')}</h2>
          <div className={cn(row, 'mt-4')}>
            <div className="flex flex-1 basis-44 items-start gap-3">
              <ShieldCheckIcon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <h3 className="text-heading-4">{t(props.member.role)}</h3>
                <p className="mt-1 text-body-sm text-subtle-foreground">
                  {t(`${props.member.role}_hint`)}
                </p>
              </div>
            </div>
            <ChangeRole {...props} />
          </div>
        </section>
        <section className="border-t border-border pt-5">
          <ChurchesTitle {...props} />
          <p className="mt-1 mb-2 text-body-sm text-subtle-foreground">{t('immediate')}</p>
          <ChurchList {...props} />
        </section>
        <AccessFooter {...props} />
      </div>
    </div>
  );
}
