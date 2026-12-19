'use client';

import { useTranslations } from 'use-intl';
import type { CounterActions } from '../../contracts';
import { CounterForm } from './CounterForm';
import { CurrentCount } from './CurrentCount';

export const CounterPage = (props: { count: number; actions: CounterActions }) => {
  const t = useTranslations('Counter');

  return (
    <>
      <h1 className="mb-2 text-heading-1 text-heading">{t('name')}</h1>
      <CounterForm actions={props.actions} />
      <div className="mt-3">
        <CurrentCount count={props.count} />
      </div>
    </>
  );
};
