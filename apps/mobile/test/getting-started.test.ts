import { describe, expect, it } from 'vitest';
import type { NavContextValue } from '../src/navigation';
import { openGettingStartedTarget } from '../src/onboarding/openTarget';
import {
  firstOpenStep,
  gettingStartedComplete,
  gettingStartedDoneCount,
  gettingStartedPath,
  gettingStartedSteps,
  gettingStartedTarget,
  trainerPersonalised,
} from '../src/onboarding/gettingStarted';

const empty = { boxCount: 0, partyCount: 0, trainerNamed: false };

describe('getting started', () => {
  it('starts with three steps and none done', () => {
    const steps = gettingStartedSteps(empty);
    expect(steps.map((step) => step.id)).toEqual(['scan', 'party', 'trainer']);
    expect(steps.every((step) => !step.done)).toBe(true);
    expect(gettingStartedDoneCount(empty)).toBe(0);
    expect(gettingStartedComplete(empty)).toBe(false);
  });

  it('derives each step from real local state', () => {
    expect(gettingStartedSteps({ ...empty, boxCount: 1 })[0]?.done).toBe(true);
    expect(gettingStartedSteps({ ...empty, partyCount: 2 })[1]?.done).toBe(true);
    expect(gettingStartedSteps({ ...empty, trainerNamed: true })[2]?.done).toBe(true);
    expect(gettingStartedDoneCount({ boxCount: 1, partyCount: 1, trainerNamed: true })).toBe(3);
    expect(gettingStartedComplete({ boxCount: 1, partyCount: 1, trainerNamed: true })).toBe(true);
  });

  it('sends every step to one deep link', () => {
    expect(gettingStartedPath(gettingStartedTarget('scan'))).toBe('/scan');
    expect(gettingStartedPath(gettingStartedTarget('trainer'))).toBe('/more');
    expect(gettingStartedPath(gettingStartedTarget('party'))).toBe('/raids');
    expect(gettingStartedPath(gettingStartedTarget('party', { topBossId: 'pikachu__normal__t1' }))).toBe(
      '/boss/pikachu__normal__t1',
    );
    expect(gettingStartedPath(gettingStartedTarget('party', { topBossId: 'a/b' }))).toBe('/boss/a%2Fb');
  });

  it('performs each target through the navigation action that writes its URL', () => {
    const calls: string[] = [];
    const nav = {
      openScan: () => calls.push('scan'),
      openBoss: (id: string) => calls.push(`boss:${id}`),
      openTab: (tab: string) => calls.push(`tab:${tab}`),
    } as unknown as NavContextValue;
    openGettingStartedTarget(nav, gettingStartedTarget('scan'));
    openGettingStartedTarget(nav, gettingStartedTarget('party', { topBossId: 'mewtwo__normal__t5' }));
    openGettingStartedTarget(nav, gettingStartedTarget('party'));
    openGettingStartedTarget(nav, gettingStartedTarget('trainer'));
    expect(calls).toEqual(['scan', 'boss:mewtwo__normal__t5', 'tab:raids', 'tab:more']);
  });

  it('offers the first unfinished step next, and nothing when complete', () => {
    const steps = gettingStartedSteps({ boxCount: 1, partyCount: 0, trainerNamed: false });
    expect(firstOpenStep(steps)?.id).toBe('party');
    expect(firstOpenStep(gettingStartedSteps({ boxCount: 1, partyCount: 1, trainerNamed: true }))).toBeNull();
  });

  it('only counts a profile that differs from the default', () => {
    const defaults = {
      displayName: 'Local Trainer',
      handle: 'local.trainer',
      team: 'none',
      trainerCode: '',
    };
    expect(trainerPersonalised(defaults)).toBe(false);
    expect(trainerPersonalised({ ...defaults, displayName: 'Misty' })).toBe(true);
    expect(trainerPersonalised({ ...defaults, handle: 'misty.water' })).toBe(true);
    expect(trainerPersonalised({ ...defaults, team: 'mystic' })).toBe(true);
    expect(trainerPersonalised({ ...defaults, trainerCode: '1234 5678 9012' })).toBe(true);
    expect(trainerPersonalised({ ...defaults, trainerCode: '1234' })).toBe(false);
    expect(trainerPersonalised({ ...defaults, displayName: '   ' })).toBe(false);
  });
});
