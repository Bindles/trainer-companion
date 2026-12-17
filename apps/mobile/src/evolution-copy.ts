import {
  EVOLUTION_ITEM_LABELS,
  EVOLUTION_LURE_LABELS,
  type EvolutionStep,
  type EvolutionTraits,
  type TypeName,
} from '@pt/engine';
import { typeName } from './theme';

type Lang = 'en' | 'ja';

function itemLabel(code: string, lang: Lang): string {
  const entry = EVOLUTION_ITEM_LABELS[code];
  if (!entry) return lang === 'ja' ? '特別なアイテム' : 'Special item';
  return lang === 'ja' ? entry.ja : entry.en;
}

function lureLabel(code: string, lang: Lang): string {
  const entry = EVOLUTION_LURE_LABELS[code];
  if (!entry) return lang === 'ja' ? '特別なルアー' : 'Special Lure';
  return lang === 'ja' ? entry.ja : entry.en;
}

function typeListLabel(types: TypeName[] | undefined, lang: Lang): string {
  if (!types || types.length === 0) return '';
  if (lang === 'ja') return types.map((type) => typeName('ja', type)).join('または');
  const names = types.map((type) => {
    const name = typeName('en', type);
    return name.charAt(0).toUpperCase() + name.slice(1);
  });
  return names.join(' or ');
}

export function buddyDistanceLabel(km: number, lang: Lang): string {
  return lang === 'ja' ? `バディ距離 ${km} km` : `Buddy distance ${km} km`;
}

export function genderRatioLabel(rate: number, lang: Lang): string {
  if (rate === -1) return lang === 'ja' ? '性別なし' : 'Genderless';
  if (rate === 0) return lang === 'ja' ? 'オスのみ' : 'Male only';
  if (rate === 8) return lang === 'ja' ? 'メスのみ' : 'Female only';
  const female = (rate / 8) * 100;
  const male = 100 - female;
  const fmt = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
  if (lang === 'ja') return `オス${fmt(male)}%・メス${fmt(female)}%`;
  return `${fmt(male)}% male · ${fmt(female)}% female`;
}

export function evolutionTraitsText(traits: EvolutionTraits, lang: Lang): string {
  const parts: string[] = [];
  if (traits.buddyKm !== undefined) parts.push(buddyDistanceLabel(traits.buddyKm, lang));
  if (traits.genderRate !== undefined) parts.push(genderRatioLabel(traits.genderRate, lang));
  return parts.join(' · ');
}

export function evolutionStepLabels(step: EvolutionStep, lang: Lang): string[] {
  const parts: string[] = [];
  if (step.candy !== undefined) parts.push(lang === 'ja' ? `アメ${step.candy}個` : `${step.candy} Candy`);
  if (step.item) {
    const name = itemLabel(step.item, lang);
    const count = step.itemCount !== undefined ? `${step.itemCount} ` : '';
    parts.push(lang === 'ja' ? `${name}${count ? `${step.itemCount}個` : ''}` : `${count}${name}`);
  } else if (step.itemCount !== undefined) {
    parts.push(lang === 'ja' ? `アイテム${step.itemCount}個` : `${step.itemCount} items`);
  }
  if (step.lure) parts.push(lureLabel(step.lure, lang));
  if (step.buddyKm !== undefined) {
    parts.push(
      lang === 'ja'
        ? `バディで${step.buddyKm} km歩く`
        : `Walk ${step.buddyKm} km as Buddy`,
    );
  } else if (step.buddy && step.hearts === undefined && step.treats === undefined) {
    parts.push(lang === 'ja' ? 'バディにする' : 'As Buddy');
  }
  if (step.hearts !== undefined) {
    parts.push(lang === 'ja' ? `バディのハートを${step.hearts}個集める` : `Earn ${step.hearts} Buddy hearts`);
  }
  if (step.treats !== undefined) {
    parts.push(lang === 'ja' ? `バディにごほうびを${step.treats}個あげる` : `Feed ${step.treats} Buddy treats`);
  }
  if (step.incense !== undefined) {
    parts.push(lang === 'ja' ? `おこうを${step.incense}個使う` : `Use ${step.incense} Incense`);
  }
  if (step.catchCount !== undefined) {
    const types = typeListLabel(step.catchTypes, lang);
    if (lang === 'ja') {
      parts.push(`${types ? `${types}タイプの` : ''}ポケモンを${step.catchCount}匹捕まえる`);
    } else {
      parts.push(`Catch ${step.catchCount} ${types ? `${types}-type ` : ''}Pokémon`);
    }
  }
  if (step.defeatCount !== undefined) {
    const types = typeListLabel(step.defeatTypes, lang);
    if (lang === 'ja') {
      parts.push(`${types ? `${types}タイプの` : ''}ポケモンを${step.defeatCount}匹倒す`);
    } else {
      parts.push(`Defeat ${step.defeatCount} ${types ? `${types}-type ` : ''}Pokémon`);
    }
  }
  if (step.raidWins !== undefined) {
    const types = typeListLabel(step.raidTypes, lang);
    if (lang === 'ja') {
      const subject = types ? `${types}タイプの` : '';
      const mode = step.maxBattles ? 'レイドまたはマックスバトル' : 'レイド';
      parts.push(`${subject}${mode}で${step.raidWins}勝`);
    } else if (types) {
      const mode = step.maxBattles ? 'raids or Max Battles' : 'raids';
      parts.push(`Win ${step.raidWins} ${mode} against ${types}-type Pokémon`);
    } else {
      parts.push(`Win ${step.raidWins} raids`);
    }
  }
  if (step.excellentThrows !== undefined) {
    parts.push(
      lang === 'ja' ? `Excellentを${step.excellentThrows}回決める` : `Make ${step.excellentThrows} Excellent Throws`,
    );
  }
  if (step.day) parts.push(lang === 'ja' ? '昼' : 'Day');
  if (step.night) parts.push(lang === 'ja' ? '夜' : 'Night');
  if (step.fullMoon) parts.push(lang === 'ja' ? '満月' : 'Full moon');
  if (step.gender === 'male') parts.push(lang === 'ja' ? 'オスのみ' : 'Male only');
  if (step.gender === 'female') parts.push(lang === 'ja' ? 'メスのみ' : 'Female only');
  if (step.upsideDown) parts.push(lang === 'ja' ? '逆さま' : 'Upside down');
  if (step.trade) parts.push(lang === 'ja' ? '交換でも進化' : 'Trade also evolves');
  if (step.special) parts.push(lang === 'ja' ? '特別な条件' : 'Special condition');
  return parts;
}

export function evolutionStepLabel(step: EvolutionStep, lang: Lang): string {
  return evolutionStepLabels(step, lang).join(' · ');
}
