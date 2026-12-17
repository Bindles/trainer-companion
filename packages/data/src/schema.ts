import type { EvolutionStep } from '@pt/engine';

/** Shapes of the committed upstream snapshots. These never leak into the app. */

export interface PvpokePokemon {
  dex: number;
  speciesName: string;
  speciesId: string;
  baseStats: { atk: number; def: number; hp: number };
  types: string[];
  fastMoves: string[];
  chargedMoves: string[];
  released?: boolean;
  tags?: string[];
  defaultIVs?: Record<string, [number, number, number, number]>;
}

export interface PvpokeMove {
  moveId: string;
  name: string;
  type: string;
  power: number;
  energy: number;
  energyGain: number;
  cooldown: number;
  turns: number;
  archetype?: string;
}

export interface PvpokeGamemaster {
  timestamp: string;
  pokemon: PvpokePokemon[];
  moves: PvpokeMove[];
}

export interface PveMove {
  id: string;
  type: string;
  power: number;
  durationMs: number;
  energyDelta: number;
}

export interface PveSnapshot {
  fullLevelCpms: number[];
  upgrade: {
    candyCost: number[];
    stardustCost: number[];
    xlCandyCost: number[];
  };
  moves: Record<string, PveMove>;
}

export interface EvolutionFixtureForm {
  buddyKm?: number;
  genderRate?: number;
  evolvesTo?: EvolutionStep[];
}

export interface EvolutionFixture {
  forms: Record<string, EvolutionFixtureForm>;
}

export interface Snapshot {
  fetchedAt: number;
  sources: Array<{ id: string; label: string; url: string; fetchedAt: number }>;
  counts: { pokemon: number; moves: number; jaNames: number; evolution?: number; genderRates?: number };
}

export interface SourceFixtures {
  pvpoke: PvpokeGamemaster;
  pve: PveSnapshot;
  jaNames: Record<string, string>;
  evolution: EvolutionFixture;
  rankings: Record<string, string[]>;
  snapshot: Snapshot;
}
