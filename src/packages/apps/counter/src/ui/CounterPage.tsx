import type { AppRuntime } from '@sundae/core/apps';
import { CounterForm } from './CounterForm';
import { CurrentCount } from './CurrentCount';

export const CounterPage = (props: { runtime: AppRuntime }) => (
  <>
    <CounterForm />

    <div className="mt-3">
      <CurrentCount runtime={props.runtime} />
    </div>
  </>
);
