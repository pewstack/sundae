'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';

export const AcceptInvitationForm = (props: { invitationId: string }) => {
  const t = useTranslations('AcceptInvitation');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleAccept = async () => {
    setIsPending(true);
    setError(null);
    const { error: acceptError } = await authClient.organization.acceptInvitation({
      invitationId: props.invitationId,
    });
    setIsPending(false);

    if (acceptError) {
      setError(acceptError.message ?? t('generic_error'));
      return;
    }

    router.push('/dashboard/organization');
    router.refresh();
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <p>{t('prompt')}</p>
      {error && <div className="text-xs text-red-500 italic">{error}</div>}
      <button
        type="button"
        className="rounded-sm bg-blue-500 px-5 py-1 font-bold text-white hover:bg-blue-600 focus:ring-3 focus:ring-blue-300/50 focus:outline-hidden disabled:pointer-events-none disabled:opacity-50"
        onClick={handleAccept}
        disabled={isPending}
      >
        {t('accept_button')}
      </button>
    </div>
  );
};
