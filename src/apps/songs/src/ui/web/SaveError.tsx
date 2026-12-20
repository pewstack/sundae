import { Alert } from '@sundae/design-system/components/alert';
import { createContext, use } from 'react';
import { useTranslations } from 'use-intl';
import type { SongsFailure } from '../../contracts';

export const SaveErrorContext = createContext<SongsFailure | undefined>(undefined);

export function SaveError() {
  const t = useTranslations('Songs');
  const error = use(SaveErrorContext);
  if (!error) {
    return null;
  }
  return (
    <Alert variant="destructive" className="print:hidden">
      {t(error)}
    </Alert>
  );
}
