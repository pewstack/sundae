'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { useAppNavigation } from '@sundae/design-system/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { InvitationActions } from './Contract';

export const AcceptInvitationForm = (props: {
  invitationId: string;
  actions: InvitationActions;
}) => {
  const t = useTranslations('AcceptInvitation');
  const { router } = useAppNavigation();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleAccept = async () => {
    setIsPending(true);
    setError(null);
    const { error: acceptError } = await props.actions.accept(props.invitationId);
    setIsPending(false);

    if (acceptError) {
      if (acceptError.code === 'INVITATION_NOT_FOUND') {
        setError(t('invalid_invitation'));
        return;
      }
      if (acceptError.code === 'YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION') {
        setError(t('wrong_account'));
        return;
      }
      setError(t('generic_error'));
      return;
    }

    router.push('/dashboard/organization');
    router.refresh();
  };

  return (
    <div className="grid gap-5">
      <h1 className="text-heading-1 text-heading">{t('meta_title')}</h1>
      <p className="text-body-md text-subtle-foreground">{t('prompt')}</p>
      {error && <Alert variant="destructive">{error}</Alert>}
      <Button type="button" onClick={handleAccept} loading={isPending}>
        {t('accept_button')}
      </Button>
    </div>
  );
};
