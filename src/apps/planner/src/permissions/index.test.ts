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

  it('separates plan details from archive access and other edits', () => {
    const reader = plannerRights({ 'planner.plans': ['read'] });
    const details = plannerRights({ 'planner.plans': ['read', 'write'] });

    expect(details).toStrictEqual({ ...reader, canEditDetails: true });
    expect(
      plannerRights({ 'planner.plans': ['read'], 'planner.archives': ['read'] }),
    ).toStrictEqual({ ...reader, canViewArchives: true });
  });

  it('allows reporting and backstage access independently of editing', () => {
    const reader = { 'planner.plans': ['read'] } as const;

    expect(plannerRights({ ...reader, 'planner.live': ['write'] }).canDirect).toBeFalsy();
    expect(
      plannerRights({ ...reader, 'planner.live': ['read'], 'planner.reports': ['write'] }),
    ).toStrictEqual({
      ...plannerRights(reader),
      canReport: true,
      canViewBackstage: true,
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
