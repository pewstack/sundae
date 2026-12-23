import { describe, expect, it } from 'vitest';
import type { PlanEdit, PlanTime } from '../contracts';
import { batchSchema, plannerChangeSchema, scheduleChangeSchema } from './index';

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

describe('Position groups', () => {
  const target = { id: plan.id, version: 1 };
  const create = { ...target, type: 'position', name: 'Sound', serviceId: null };
  const regroup = { ...target, type: 'regroup', positionId: crypto.randomUUID() };
  const rotate = {
    type: 'rotate',
    serviceTypeId: plan.serviceTypeId,
    name: 'Sound',
    time: null,
    from: plan.date,
    to: plan.date,
    users: ['sam'],
    every: 1,
  };

  it.each([
    { fields: {}, group: null },
    { fields: { group: null }, group: null },
    { fields: { group: '  \t' }, group: null },
    { fields: { group: '  Production  ' }, group: 'Production' },
  ])('normalizes labels for creation, regrouping and rotation in case %#', ({ fields, group }) => {
    expect(scheduleChangeSchema.parse({ ...create, ...fields })).toStrictEqual({
      ...create,
      group,
    });
    expect(scheduleChangeSchema.parse({ ...regroup, ...fields })).toStrictEqual({
      ...regroup,
      group,
    });
    expect(batchSchema.parse({ ...rotate, ...fields })).toStrictEqual({ ...rotate, group });
  });

  it.each([42, 'x'.repeat(101), 'one\0two', '\uD800'])(
    'rejects invalid labels in case %#',
    (group) => {
      expect(scheduleChangeSchema.safeParse({ ...create, group }).success).toBeFalsy();
      expect(scheduleChangeSchema.safeParse({ ...regroup, group }).success).toBeFalsy();
      expect(batchSchema.safeParse({ ...rotate, group }).success).toBeFalsy();
    },
  );

  it.each([
    { version: 0 },
    { version: undefined },
    { positionId: 'other' },
    { userId: 'sam' },
    { serviceId: service.id },
    { name: 'Slides' },
  ])('rejects malformed or unrelated regroup fields in case %#', (fields) => {
    expect(scheduleChangeSchema.safeParse({ ...regroup, ...fields }).success).toBeFalsy();
  });
});
