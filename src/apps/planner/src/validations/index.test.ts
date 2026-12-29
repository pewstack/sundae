import { describe, expect, it } from 'vitest';
import type { PlanEdit, PlanTime } from '../contracts';
import {
  batchSchema,
  candidateRequestSchema,
  plannerChangeSchema,
  scheduleChangeSchema,
} from './index';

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

describe('Volunteer responses', () => {
  const request = { id: plan.id, requestId: crypto.randomUUID() };
  const decline = { type: 'respond', ...request, response: 'declined' };

  it('keeps legacy replies and restricts reasons to declines and withdrawals', () => {
    expect(scheduleChangeSchema.parse(decline)).toStrictEqual(decline);
    expect(scheduleChangeSchema.parse({ ...decline, reason: '  Away  ' })).toStrictEqual({
      ...decline,
      reason: 'Away',
    });
    expect(
      scheduleChangeSchema.safeParse({ ...decline, reason: 'x'.repeat(501) }).success,
    ).toBeFalsy();
    expect(
      scheduleChangeSchema.safeParse({ ...decline, response: 'accepted', reason: 'Away' }).success,
    ).toBeFalsy();
  });

  it('rejects a chosen identity or an unversioned signup', () => {
    const signup = {
      type: 'signup',
      id: plan.id,
      positionId: service.id,
      offerId: crypto.randomUUID(),
    };

    expect(scheduleChangeSchema.safeParse(signup).success).toBeFalsy();
    expect(
      scheduleChangeSchema.safeParse({ ...signup, version: 1, userId: 'other' }).success,
    ).toBeFalsy();
  });
});

describe('Planner change validation', () => {
  it('rejects publication requests from an older client', () => {
    const change = { type: 'publish', id: plan.id, version: 1, notify: true };

    expect(plannerChangeSchema.safeParse(change).success).toBeFalsy();
  });

  it('accepts equal starts on different days and defaults new setup calls to opt in', () => {
    const next = { ...service, id: crypto.randomUUID(), dayOffset: 1 };
    const setup = { ...service, id: crypto.randomUUID(), kind: 'setup' };
    const change = { type: 'plan', plan: { ...plan, times: [service, next, setup] } };

    expect(plannerChangeSchema.parse(change)).toMatchObject({
      plan: { times: [service, next, { ...setup, optIn: true }] },
    });
  });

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

describe('Candidate review', () => {
  const request = { id: plan.id, positionId: crypto.randomUUID(), version: 1 };
  const assign = { ...request, type: 'assign', userId: 'sam' };

  it('accepts a versioned position and optional assignment warnings', () => {
    expect(candidateRequestSchema.parse(request)).toStrictEqual(request);
    expect(scheduleChangeSchema.parse(assign)).toStrictEqual(assign);

    const change = { ...assign, reviewedWarnings: { unavailable: true, overlap: false } };

    expect(scheduleChangeSchema.parse(change)).toStrictEqual(change);
  });

  it.each([
    { version: 0 },
    { version: 1.5 },
    { version: '1' },
    { id: 'Sunday' },
    { positionId: undefined },
    { positionId: 'Slides' },
    { userId: 'sam' },
    { churchId: 'south' },
    { published: true },
    { search: 'Jo' },
  ])('rejects invalid candidate requests in case %#', (fields) => {
    expect(candidateRequestSchema.safeParse({ ...request, ...fields }).success).toBeFalsy();
  });

  it.each([
    null,
    [],
    { overlap: true },
    { unavailable: false },
    { overlap: 1, unavailable: false },
    { overlap: false, unavailable: 'false' },
    { overlap: true, unavailable: true, userId: 'sam' },
  ])('rejects malformed or extra warning fields in case %#', (reviewedWarnings) => {
    expect(scheduleChangeSchema.safeParse({ ...assign, reviewedWarnings }).success).toBeFalsy();
  });
});

describe('Position groups', () => {
  const target = { id: plan.id, version: 1 };
  const create = { ...target, type: 'position', name: 'Sound', serviceId: null };
  const regroup = { ...target, type: 'regroup', positionId: crypto.randomUUID() };
  const rotate = {
    type: 'rotate',
    plans: [target],
    serviceTypeId: plan.serviceTypeId,
    name: 'Sound',
    time: null,
    from: plan.date,
    to: plan.date,
    users: ['sam'],
    every: 1,
  };

  it.each([
    { reason: 'missing plans', plans: undefined },
    { reason: 'an empty selection', plans: [] },
    { reason: 'duplicate plans', plans: [target, target] },
    { reason: 'an invalid version', plans: [{ ...target, version: 0 }] },
  ])('rejects a rotation with $reason', ({ plans }) => {
    expect(batchSchema.safeParse({ ...rotate, plans }).success).toBeFalsy();
  });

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
