import { useRouter } from 'next/navigation';
import { useRef, useTransition } from 'react';
import type { FilterNavigation, PlannerFilters } from '@/libs/PlannerNavigation';

export function usePlannerNavigation(state: FilterNavigation, current?: PlannerFilters) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const request = useRef(0);

  return (options: {
    path: (filterId?: string) => string;
    filters?: PlannerFilters;
    replace?: boolean;
  }) => {
    request.current += 1;
    const { search, series, season } = options.filters ?? {};
    function visit(id?: string) {
      const path = options.path(id);
      if (options.replace) {
        router.replace(path, { scroll: false });
      } else {
        router.push(path, { scroll: false });
      }
    }

    if (!search && !series && !season) {
      visit();
    } else if (
      state.filterId &&
      search === current?.search &&
      series === current?.series &&
      season === current?.season
    ) {
      visit(state.filterId);
    } else {
      const pending = request.current;
      const origin = window.location.href;
      startTransition(async () => {
        const id = await state.saveFilters(search ? { search } : { series, season });
        if (pending === request.current && origin === window.location.href) {
          if (id) {
            visit(id);
          } else {
            router.refresh();
          }
        }
      });
    }
  };
}
