/**
 * Refresh the committed source fixtures from PvPoke, PokeMiners and PokeAPI.
 *
 * The app never calls any of these at runtime. This script is the only place
 * that touches the network, and it is run by CI, not by the phone.
 *
 *   npx tsx packages/data/scripts/refresh-fixtures.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractEvolutionFixture, parseGenderRates, type PmEvolutionTemplate } from '../src/evolution.js';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures');
const PVPOKE = 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/gamemaster.json';
const POKEMINERS = 'https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json';
const JA_NAMES = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv';
const GENDER_RATES = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv';
const RANKINGS = (cap: number) =>
  `https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/all/overall/rankings-${cap}.json`;

interface PmTemplate {
  templateId: string;
  data: {
    moveSettings?: {
      movementId: string;
      pokemonType: string;
      power: number;
      durationMs: number;
      energyDelta: number;
    };
    playerLevel?: { cpMultiplier: number[] };
    pokemonUpgrades?: {
      candyCost: number[];
      stardustCost: number[];
      xlCandyCost: number[];
    };
  };
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { 'user-agent': 'trainer-companion-data-pipeline' } });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
  return (await response.json()) as T;
}

function trimPvpoke(raw: any): any {
  return {
    timestamp: raw.timestamp,
    pokemon: raw.pokemon.map((p: any) => ({
      dex: p.dex,
      speciesName: p.speciesName,
      speciesId: p.speciesId,
      baseStats: p.baseStats,
      types: p.types,
      fastMoves: p.fastMoves,
      chargedMoves: p.chargedMoves,
      released: p.released,
      tags: p.tags,
      defaultIVs: p.defaultIVs,
    })),
    moves: raw.moves.map((m: any) => ({
      moveId: m.moveId,
      name: m.name,
      type: m.type,
      power: m.power,
      energy: m.energy,
      energyGain: m.energyGain,
      cooldown: m.cooldown,
      turns: m.turns,
      archetype: m.archetype,
    })),
  };
}

function parseJapaneseNames(csv: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = csv.trim().split('\n').slice(1);
  for (const line of lines) {
    const match = /^(\d+),(\d+),(?:"([^"]*)"|([^,]+)),/.exec(line);
    if (!match) continue;
    // PokeAPI language id 1 is Japanese.
    if (match[2] !== '1') continue;
    out[match[1]!] = (match[3] ?? match[4] ?? '').trim();
  }
  return out;
}

export async function refreshFixtures(): Promise<void> {
  mkdirSync(FIXTURES, { recursive: true });
  const fetchedAt = Date.now();

  console.log('Fetching PvPoke gamemaster…');
  const pvpokeRaw = await getJson<any>(PVPOKE);
  const pvpoke = trimPvpoke(pvpokeRaw);

  console.log('Fetching PokeMiners game master (about 20 MB)…');
  const pm = await getJson<PmTemplate[]>(POKEMINERS);
  const level = pm.find((t) => t.templateId === 'PLAYER_LEVEL_SETTINGS');
  const upgrade = pm.find((t) => t.templateId === 'POKEMON_UPGRADE_SETTINGS');
  if (!level?.data.playerLevel || !upgrade?.data.pokemonUpgrades) {
    throw new Error('PokeMiners: expected level and upgrade settings templates');
  }
  const moves: Record<string, any> = {};
  for (const template of pm) {
    const settings = template.data.moveSettings;
    if (!settings?.movementId) continue;
    moves[settings.movementId] = {
      id: settings.movementId,
      type: settings.pokemonType.replace('POKEMON_TYPE_', '').toLowerCase(),
      power: settings.power,
      durationMs: settings.durationMs,
      energyDelta: settings.energyDelta,
    };
  }
  const pokeminers = {
    fullLevelCpms: level.data.playerLevel.cpMultiplier.slice(0, 51),
    upgrade: upgrade.data.pokemonUpgrades,
    moves,
  };

  console.log('Fetching Japanese names…');
  const csvResponse = await fetch(JA_NAMES);
  if (!csvResponse.ok) throw new Error(`JA names -> HTTP ${csvResponse.status}`);
  const ja = parseJapaneseNames(await csvResponse.text());

  console.log('Fetching gender ratios…');
  const speciesResponse = await fetch(GENDER_RATES);
  if (!speciesResponse.ok) throw new Error(`Gender rates -> HTTP ${speciesResponse.status}`);
  const genderRates = parseGenderRates(await speciesResponse.text());
  const evolution = extractEvolutionFixture(pm as unknown as PmEvolutionTemplate[], pvpoke, genderRates);

  console.log('Fetching PvPoke rankings…');
  const rankings: Record<string, string[]> = {};
  for (const cap of [1500, 2500, 10000]) {
    const rows = await getJson<Array<{ speciesId: string; rating: number }>>(RANKINGS(cap));
    rankings[String(cap)] = rows.slice(0, 300).map((r) => r.speciesId);
  }

  writeFileSync(join(FIXTURES, 'pvpoke.gamemaster.json'), JSON.stringify(pvpoke));
  writeFileSync(join(FIXTURES, 'pokeminers.moves.json'), JSON.stringify(pokeminers));
  writeFileSync(join(FIXTURES, 'ja-names.json'), JSON.stringify(ja));
  writeFileSync(join(FIXTURES, 'evolution.json'), JSON.stringify(evolution));
  writeFileSync(join(FIXTURES, 'rankings.json'), JSON.stringify(rankings));
  writeFileSync(
    join(FIXTURES, 'snapshot.json'),
    JSON.stringify(
      {
        fetchedAt,
        sources: [
          { id: 'pvpoke', label: 'PvPoke gamemaster', url: PVPOKE, fetchedAt },
          { id: 'pokeminers', label: 'PokeMiners game masters', url: POKEMINERS, fetchedAt },
          { id: 'pokeapi', label: 'PokeAPI Japanese species names', url: JA_NAMES, fetchedAt },
          {
            id: 'pokeapi-species',
            label: 'PokeAPI species gender ratios and evolution inputs',
            url: GENDER_RATES,
            fetchedAt,
          },
        ],
        counts: {
          pokemon: pvpoke.pokemon.length,
          moves: Object.keys(moves).length,
          jaNames: Object.keys(ja).length,
          evolution: Object.keys(evolution.forms).length,
          genderRates: Object.keys(genderRates).length,
        },
      },
      null,
      2,
    ),
  );

  console.log(
    `Wrote fixtures: ${pvpoke.pokemon.length} forms, ${Object.keys(moves).length} PvE moves, ${Object.keys(ja).length} Japanese names, ${Object.keys(evolution.forms).length} evolution rows.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  refreshFixtures().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
