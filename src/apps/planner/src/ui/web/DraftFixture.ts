import type { DraftAction, PlanEdit, ServiceType } from '../../contracts';
import { localDate } from '../../Schedule';

export function newPlan(type: ServiceType): PlanEdit {
  return {
    id: crypto.randomUUID(),
    version: 0,
    serviceTypeId: type.id,
    title: '',
    theme: '',
    scripture: '',
    notes: '',
    venue: type.venue,
    date: localDate(type.timezone),
    timezone: type.timezone,
    times: [
      {
        id: crypto.randomUUID(),
        kind: 'service',
        dayOffset: 0,
        time: type.time,
        label: '',
      },
    ],
  };
}

export function blankDraft(type: ServiceType): DraftAction {
  return async (request) =>
    await Promise.resolve({
      source: { kind: 'blank' },
      templates: [],
      plans: [],
      preview: {
        fingerprint: 'defaults',
        plan: {
          ...newPlan(type),
          serviceTypeId: request.serviceTypeId,
          date: request.day ?? '2030-03-03',
        },
        items: 0,
        positions: 0,
        manual: 0,
      },
    });
}
