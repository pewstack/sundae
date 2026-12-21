import { describe, expect, it } from 'vitest';
import type { PlanEdit, PlanTime } from '../contracts';
import { plannerChangeSchema } from './index';

const service: PlanTime = {
  id: crypto.randomUUID(),
  kind: 'service',
  dayOffset: 0,
  time: '09:00',
  label: '',
};
const plan: PlanEdit = {
  id: crypto.randomUUID(),
  version: 0,
  serviceTypeId: crypto.randomUUID(),
  date: '2028-02-29',
  timezone: 'Europe/Stockholm',
  title: '',
  theme: '',
  scripture: '',
  venue: '',
  notes: '',
  times: [service],
};

describe('Planner change validation', () => {
  it('accepts a dated plan without a special title', () => {
    expect(plannerChangeSchema.safeParse({ type: 'plan', plan }).success).toBeTruthy();
  });

  it.each([
    { date: '2029-02-29' },
    { timezone: 'Atlantis' },
    { version: -1 },
    { churchId: 'south' },
    { archived: true },
    { theme: 'one\0two' },
    { notes: 'a'.repeat(10_001) },
    { times: [] },
    { times: [{ ...service, kind: 'rehearsal' }] },
    { times: [{ ...service, dayOffset: 1 }] },
    { times: [{ ...service, time: '24:00' }] },
    { times: [service, { ...service, id: crypto.randomUUID() }] },
    { times: [service, { ...service, time: '11:00' }] },
  ])('rejects invalid plan data in case %#', (fields) => {
    expect(
      plannerChangeSchema.safeParse({ type: 'plan', plan: { ...plan, ...fields } }).success,
    ).toBeFalsy();
  });
});
