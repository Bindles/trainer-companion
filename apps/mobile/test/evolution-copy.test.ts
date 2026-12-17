import { describe, expect, it } from 'vitest';
import {
  buddyDistanceLabel,
  evolutionStepLabel,
  evolutionStepLabels,
  evolutionTraitsText,
  genderRatioLabel,
} from '../src/evolution-copy';

describe('evolution copy', () => {
  it('writes buddy distance and gender ratios in EN and JA', () => {
    expect(buddyDistanceLabel(3, 'en')).toBe('Buddy distance 3 km');
    expect(buddyDistanceLabel(3, 'ja')).toBe('バディ距離 3 km');
    expect(genderRatioLabel(1, 'en')).toBe('87.5% male · 12.5% female');
    expect(genderRatioLabel(1, 'ja')).toBe('オス87.5%・メス12.5%');
    expect(genderRatioLabel(4, 'en')).toBe('50% male · 50% female');
    expect(genderRatioLabel(-1, 'en')).toBe('Genderless');
    expect(genderRatioLabel(-1, 'ja')).toBe('性別なし');
    expect(genderRatioLabel(0, 'en')).toBe('Male only');
    expect(genderRatioLabel(8, 'ja')).toBe('メスのみ');
    expect(evolutionTraitsText({ buddyKm: 5, genderRate: 4 }, 'en')).toBe(
      'Buddy distance 5 km · 50% male · 50% female',
    );
  });

  it('labels every evolution condition in EN and JA', () => {
    const step = {
      to: 'appletun',
      candy: 200,
      item: 'ITEM_SWEET_APPLE',
      itemCount: 20,
    };
    expect(evolutionStepLabel(step, 'en')).toBe('200 Candy · 20 Sweet Apple');
    expect(evolutionStepLabel(step, 'ja')).toBe('アメ200個 · あまーいりんご20個');
    expect(evolutionStepLabels({ to: 'espeon', candy: 25, buddyKm: 10, buddy: true, day: true }, 'en')).toEqual([
      '25 Candy',
      'Walk 10 km as Buddy',
      'Day',
    ]);
    expect(
      evolutionStepLabels({ to: 'x', gender: 'female', fullMoon: true, upsideDown: true, trade: true, special: true }, 'en'),
    ).toEqual(['Full moon', 'Female only', 'Upside down', 'Trade also evolves', 'Special condition']);
    expect(
      evolutionStepLabels({ to: 'x', lure: 'ITEM_TROY_DISK_MAGNETIC', night: true, gender: 'male' }, 'ja'),
    ).toEqual(['マグネットルアー', '夜', 'オスのみ']);
    expect(evolutionStepLabels({ to: 'x', item: 'ITEM_UNKNOWN' }, 'en')).toEqual(['Special item']);
    expect(evolutionStepLabels({ to: 'x', lure: 'ITEM_TROY_DISK_UNKNOWN' }, 'ja')).toEqual(['特別なルアー']);
  });

  it('labels quest-based requirements and Zygarde Cells in EN and JA', () => {
    expect(evolutionStepLabel({ to: 'x', candy: 100, buddyKm: 7, buddy: true, day: true }, 'en')).toBe(
      '100 Candy · Walk 7 km as Buddy · Day',
    );
    expect(evolutionStepLabel({ to: 'x', candy: 100, buddyKm: 7, buddy: true, day: true }, 'ja')).toBe(
      'アメ100個 · バディで7 km歩く · 昼',
    );
    expect(evolutionStepLabels({ to: 'x', candy: 400, night: true, hearts: 10, buddy: true }, 'en')).toEqual([
      '400 Candy',
      'Earn 10 Buddy hearts',
      'Night',
    ]);
    expect(evolutionStepLabels({ to: 'x', candy: 25, hearts: 70, buddy: true }, 'ja')).toEqual([
      'アメ25個',
      'バディのハートを70個集める',
    ]);
    expect(evolutionStepLabel({ to: 'x', candy: 50, catchCount: 32, catchTypes: ['dark'] }, 'en')).toBe(
      '50 Candy · Catch 32 Dark-type Pokémon',
    );
    expect(
      evolutionStepLabel({ to: 'x', candy: 100, defeatCount: 30, defeatTypes: ['ghost', 'psychic'] }, 'ja'),
    ).toBe('アメ100個 · ゴーストまたはエスパータイプのポケモンを30匹倒す');
    expect(
      evolutionStepLabels(
        { to: 'x', candy: 200, raidWins: 30, raidTypes: ['water'], maxBattles: true },
        'en',
      ),
    ).toEqual(['200 Candy', 'Win 30 raids or Max Battles against Water-type Pokémon']);
    expect(
      evolutionStepLabel({ to: 'x', candy: 200, raidWins: 30, raidTypes: ['water'], maxBattles: true }, 'ja'),
    ).toBe('アメ200個 · みずタイプのレイドまたはマックスバトルで30勝');
    expect(evolutionStepLabels({ to: 'x', candy: 50, incense: 1 }, 'en')).toEqual(['50 Candy', 'Use 1 Incense']);
    expect(evolutionStepLabels({ to: 'x', candy: 50, treats: 25, buddy: true }, 'ja')).toEqual([
      'アメ50個',
      'バディにごほうびを25個あげる',
    ]);
    expect(evolutionStepLabels({ to: 'x', candy: 50, excellentThrows: 10 }, 'en')).toEqual([
      '50 Candy',
      'Make 10 Excellent Throws',
    ]);
    expect(evolutionStepLabel({ to: 'x', item: 'ITEM_ZYGARDE_CELLS', itemCount: 200 }, 'en')).toBe(
      '200 Zygarde Cells',
    );
    expect(evolutionStepLabel({ to: 'x', item: 'ITEM_ZYGARDE_CELLS', itemCount: 200 }, 'ja')).toBe(
      'ジガルデ・セル200個',
    );
  });
});
