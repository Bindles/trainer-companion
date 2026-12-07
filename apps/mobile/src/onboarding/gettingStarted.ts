/**
 * First-run progress for the Today checklist.
 *
 * Steps are derived from real local state, not from a tour counter: a trainer
 * who scans before opening Today must not be asked to scan again. The module
 * stays pure so the rules are testable and the screen only lays them out.
 */

import { routePath, SCAN_PATH, TAB_PATHS } from '../navigation/paths';

export type GettingStartedStepId = 'scan' | 'party' | 'trainer';

export interface GettingStartedInput {
  /** Non-deleted Pokémon in the local box. */
  boxCount: number;
  /** Non-deleted saved parties. */
  partyCount: number;
  /** True once the trainer has made the local profile their own. */
  trainerNamed: boolean;
}

export interface GettingStartedStep {
  id: GettingStartedStepId;
  labelEn: string;
  labelJa: string;
  /** One line for the Today checklist. */
  detailEn: string;
  detailJa: string;
  /** The longer first-run explanation, kept here so both surfaces agree. */
  bodyEn: string;
  bodyJa: string;
  done: boolean;
}

/** A profile stops being the default once name, team or trainer code changes. */
export function trainerPersonalised(profile: {
  displayName: string;
  handle: string;
  team: string;
  trainerCode: string;
}): boolean {
  if (profile.trainerCode.replace(/\D/g, '').length === 12) return true;
  if (profile.team !== 'none') return true;
  const name = profile.displayName.trim();
  if (name && name !== 'Local Trainer') return true;
  const handle = profile.handle.trim().replace(/^@/, '');
  return Boolean(handle && handle !== 'local.trainer');
}

export function gettingStartedSteps(input: GettingStartedInput): GettingStartedStep[] {
  return [
    {
      id: 'scan',
      labelEn: 'Scan your first Pokémon',
      labelJa: '最初のポケモンをスキャン',
      detailEn: 'Auto IV reads the appraisal on this device.',
      detailJa: '自動IVがアセスメントを端末内で読み取ります。',
      bodyEn:
        'Auto IV reads the appraisal screen on this device. Confident CP, species and IVs save to your Box; ambiguous reads wait for one confirmation. Nothing is uploaded.',
      bodyJa:
        '自動IVがアセスメント画面を端末内で読み取ります。高信頼のCP・種族・個体値はボックスに保存し、曖昧な結果だけ確認を求めます。アップロードはしません。',
      done: input.boxCount > 0,
    },
    {
      id: 'party',
      labelEn: 'Build a raid party',
      labelJa: 'レイドパーティを組む',
      detailEn: 'Six picks that fit the lobby you are in.',
      detailJa: '参加ロビーに合う6匹を選びます。',
      bodyEn:
        'The party builder ranks six picks from your Box for the lobby you are actually in. It explains every pick and never transfers a Pokémon for you.',
      bodyJa:
        'パーティ編成は、参加するロビーに合わせてボックスから6匹を選び、理由も表示します。ポケモンを自動で送ることはありません。',
      done: input.partyCount > 0,
    },
    {
      id: 'trainer',
      labelEn: 'Make the trainer card yours',
      labelJa: 'トレーナーカードを自分用に',
      detailEn: 'Name, team and trainer code stay on this device.',
      detailJa: '名前・チーム・トレーナーコードは端末内に保存されます。',
      bodyEn:
        'Your name, team and trainer code stay on this device. An account is optional, and nothing in the core loop asks for one.',
      bodyJa:
        '名前・チーム・トレーナーコードは端末内に保存されます。アカウントは任意で、基本操作では求められません。',
      done: input.trainerNamed,
    },
  ];
}

/**
 * Where a step goes. The Today checklist and the first-run modal both resolve
 * their destination here, so a step can never point at two different screens.
 */
export type GettingStartedTarget =
  | { kind: 'scan' }
  | { kind: 'boss'; bossId: string }
  | { kind: 'raids' }
  | { kind: 'more' };

/** The deep link a step opens. Kept next to the target for tests and copy. */
export function gettingStartedPath(target: GettingStartedTarget): string {
  switch (target.kind) {
    case 'scan':
      return SCAN_PATH;
    case 'boss':
      // Build the link through the router's own mapper, so a step can never
      // advertise a URL the parser does not understand.
      return routePath({ name: 'boss', key: 'step', bossIdOrFormId: target.bossId }, 'raids');
    case 'raids':
      return TAB_PATHS.raids;
    case 'more':
      return TAB_PATHS.more;
  }
}

export function gettingStartedTarget(
  id: GettingStartedStepId,
  context: { topBossId?: string | null } = {},
): GettingStartedTarget {
  switch (id) {
    case 'scan':
      return { kind: 'scan' };
    case 'party':
      // The party builder lives on a boss page. Without a rotation in the
      // bundle, the boss list is the honest destination.
      return context.topBossId ? { kind: 'boss', bossId: context.topBossId } : { kind: 'raids' };
    case 'trainer':
      return { kind: 'more' };
  }
}

/** The step a first-run card should offer next. */
export function firstOpenStep(steps: GettingStartedStep[]): GettingStartedStep | null {
  return steps.find((step) => !step.done) ?? null;
}

export function gettingStartedComplete(input: GettingStartedInput): boolean {
  return gettingStartedSteps(input).every((step) => step.done);
}

export function gettingStartedDoneCount(input: GettingStartedInput): number {
  return gettingStartedSteps(input).filter((step) => step.done).length;
}
