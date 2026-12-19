import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Card, CardDescription, CardTitle } from '@sundae/design-system/components/card';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

function Invitation() {
  const t = useTranslations('Stories');
  const [state, setState] = useState<'idle' | 'invalid' | 'sent'>('idle');

  return (
    <Card className="mx-auto max-w-sm">
      <CardTitle>{t('invitation')}</CardTitle>
      <CardDescription>{t('invitation_detail')}</CardDescription>
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          setState('sent');
        }}
      >
        <Field
          label={t('email')}
          description={t('preview_email')}
          error={state === 'invalid' ? t('email_error') : undefined}
        >
          <Input
            type="email"
            autoComplete="off"
            required
            defaultValue="lea@example.org"
            onChange={() => {
              setState('idle');
            }}
            onInvalid={(event) => {
              event.preventDefault();
              setState('invalid');
              event.currentTarget.focus();
            }}
          />
        </Field>
        {state === 'sent' ? (
          <Alert variant="success">{t('link_ready')}</Alert>
        ) : (
          <Button type="submit">{t('sign_in')}</Button>
        )}
      </form>
    </Card>
  );
}

const meta = preview.meta({
  title: 'Patterns/Authentication',
  tags: ['fictional'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          'Name the organization before asking for an email address. Keep the correction next to the field and the confirmation visible after submission. This local example sends no email and creates no account.',
      },
    },
  },
});

export const InvitationLink = meta.story({ render: Invitation });
