import { fullPermissionSet } from '@sundae/libs/registry';
import { describe, expect, it } from 'vitest';
import { plannerApp } from '../AppDefinition';
import { plannerRights } from './index';

const all = fullPermissionSet([plannerApp]);

describe(plannerRights, () => {
  it('grants every operation to an administrator', () => {
    expect(Object.values(plannerRights(all)).every(Boolean)).toBeTruthy();
  });

  it('requires plan read access for every operation', () => {
    expect(plannerRights({ ...all, 'planner.plans': [] })).toStrictEqual(plannerRights({}));
    expect(Object.values(plannerRights({})).some(Boolean)).toBeFalsy();
  });

  it('allows reporting and music history without giving access to drafts', () => {
    const rights = plannerRights({ ...all, 'planner.drafts': ['write'] });
    expect(rights).toStrictEqual({
      ...plannerRights({}),
      canRead: true,
      canViewHistory: true,
      canReport: true,
      canDirect: true,
      canViewBackstage: true,
    });
  });

  it('separates backstage access and control from a publishing grant', () => {
    const publisher = { 'planner.plans': ['read'], 'planner.publication': ['write'] } as const;
    expect(plannerRights(publisher).canViewBackstage).toBeFalsy();
    expect(plannerRights({ ...publisher, 'planner.live': ['write'] }).canDirect).toBeFalsy();
    expect(plannerRights({ ...publisher, 'planner.live': ['read'] })).toMatchObject({
      canViewBackstage: true,
      canDirect: false,
      canViewDrafts: false,
    });
  });

  it('requires scheduling read access for all volunteer management', () => {
    expect(plannerRights({ ...all, 'planner.scheduling': ['write'] })).toStrictEqual({
      ...plannerRights(all),
      canViewTeam: false,
      canManagePositions: false,
      canManageTeams: false,
      canAssignLed: false,
      canRequestLed: false,
      canAssign: false,
      canSendRequests: false,
    });
  });
});
