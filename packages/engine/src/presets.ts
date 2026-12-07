import type { LobbyConfig, PartyConfig, PartyMode, PartyPresetId, Weather } from './types.js';

export const DEFAULT_LOBBY: LobbyConfig = {
  players: 1,
  remote: false,
  friendship: 'none',
  partySize: 1,
  partyPower: false,
  megaFormId: null,
  megaLevel: 0,
  weather: 'none',
  dodge: 'none',
  remotePenalty: 0.9,
};

export interface PresetDefinition {
  id: PartyPresetId;
  labelEn: string;
  labelJa: string;
  descriptionEn: string;
  descriptionJa: string;
  lobby: Partial<LobbyConfig>;
  mode: PartyMode;
}

/**
 * Six presets, one tap each. The advanced panel is for the 5% of lobbies that
 * do not fit one of these; it is never on the default path.
 */
export const PRESETS: readonly PresetDefinition[] = [
  {
    id: 'solo',
    labelEn: 'Solo',
    labelJa: 'ソロ',
    descriptionEn: '1 player, in person, no Party Power',
    descriptionJa: '1人・現地・パーティパワーなし',
    lobby: { players: 1, remote: false, partySize: 1, partyPower: false, friendship: 'none' },
    mode: 'max_dps',
  },
  {
    id: 'duo',
    labelEn: 'Duo',
    labelJa: '2人',
    descriptionEn: '2 players, in person, 2-trainer Party Power',
    descriptionJa: '2人・現地・2人用パーティパワー',
    lobby: { players: 2, remote: false, partySize: 2, partyPower: true, friendship: 'best' },
    mode: 'max_tdo',
  },
  {
    id: 'party_of_3',
    labelEn: 'Party of 3',
    labelJa: '3人パーティ',
    descriptionEn: '3 players, in person, 3-trainer Party Power',
    descriptionJa: '3人・現地・3人用パーティパワー',
    lobby: { players: 3, remote: false, partySize: 3, partyPower: true, friendship: 'best' },
    mode: 'max_dps',
  },
  {
    id: 'remote_lobby_of_6',
    labelEn: 'Remote lobby of 6',
    labelJa: 'リモート6人',
    descriptionEn: '6 players, remote, no Party Power, remote damage estimate',
    descriptionJa: '6人・リモート・パーティパワーなし・リモート補正あり',
    lobby: { players: 6, remote: true, partySize: 1, partyPower: false, friendship: 'best' },
    mode: 'max_dps',
  },
  {
    id: 'raid_hour_crowd',
    labelEn: 'Raid hour crowd',
    labelJa: 'レイドアワー大人数',
    descriptionEn: '20 players, in person, 4-trainer Party Power',
    descriptionJa: '20人・現地・4人用パーティパワー',
    lobby: { players: 20, remote: false, partySize: 4, partyPower: true, friendship: 'best' },
    mode: 'max_dps',
  },
  {
    id: 'custom',
    labelEn: 'Custom',
    labelJa: 'カスタム',
    descriptionEn: 'Whatever the advanced panel holds, remembered per boss',
    descriptionJa: '詳細設定の内容をボスごとに記憶',
    lobby: {},
    mode: 'max_dps',
  },
];

export function presetDefinition(id: PartyPresetId): PresetDefinition {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;
}

export function presetConfig(
  id: PartyPresetId,
  overrides: Partial<LobbyConfig> = {},
  weather: Weather = 'none',
  mode?: PartyMode,
): PartyConfig {
  const preset = presetDefinition(id);
  const lobby: LobbyConfig = {
    ...DEFAULT_LOBBY,
    ...preset.lobby,
    ...overrides,
    weather: overrides.weather ?? weather,
  };
  return {
    preset: id,
    lobby,
    mode: mode ?? preset.mode,
    filters: { allowShadow: true, requireOwnedMoves: true, keepOneEach: false },
  };
}

export function modeLabel(mode: PartyMode): { en: string; ja: string } {
  switch (mode) {
    case 'max_dps':
      return { en: 'Max DPS', ja: '最大DPS' };
    case 'max_tdo':
      return { en: 'Max TDO', ja: '最大TDO' };
    case 'survive_clock':
      return { en: 'Survive the clock', ja: '時間切れ回避' };
    case 'cheapest':
      return { en: 'Cheapest', ja: '節約' };
    case 'keep_one_each':
      return { en: 'Keep one of each', ja: '各種1匹キープ' };
  }
}
