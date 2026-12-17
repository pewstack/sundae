import type { AppRuntime } from '@sundae/core/apps';
import { getTranslations } from 'next-intl/server';
import { CounterForm } from './CounterForm';
import { CurrentCount } from './CurrentCount';

export const CounterPage = async (props: { runtime: AppRuntime }) => {
  const t = await getTranslations('Counter');

  return (
    <>
      <h1 className="mb-2 text-heading-1 text-heading">{t('meta_title')}</h1>
      <CounterForm />
      <div className="mt-3">
        <CurrentCount runtime={props.runtime} />
      </div>
    </>
  );
};
