// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { purificationPreview, type Form, type OwnedPokemon } from '@pt/engine';
import { PurificationCard } from '../src/components/purification-card';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const form = { base: { atk: 261, def: 193, sta: 239 } } as Form;
const source = { levelX2: 16 } as OwnedPokemon;
const ivs = { atk: 13, def: 12, sta: 14 };

let root: Root | null = null;
let container: HTMLElement | null = null;

beforeEach(() => {
  appState.current = { tr: (en: string) => en };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(element: React.ReactElement) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
}

describe('PurificationCard', () => {
  it('previews IVs, the level raise, CP, Return and the cost caveat', async () => {
    const preview = purificationPreview({ form, ivs, levelX2: source.levelX2, trainerLevel: 30 });
    await render(<PurificationCard form={form} source={source} ivs={ivs} trainerLevel={30} />);

    const text = container?.textContent ?? '';
    expect(text).toContain('PURIFICATION PREVIEW');
    expect(text).toContain('IV 13/12/14 → 15/14/15');
    expect(text).toContain(`L8 → L${preview.levelX2 / 2}`);
    expect(text).toContain(`${preview.cpBefore} → ${preview.cp}`);
    expect(text).toContain(`Raises it to L${preview.levelX2 / 2}: trainer level, capped at L25.`);
    expect(text).toContain('Return replaces Frustration.');
    expect(text).toContain('The game shows the Purify Stardust and Candy cost before you confirm. Species costs vary.');
  });

  it('does not claim a level raise when the Pokémon is already higher', async () => {
    await render(
      <PurificationCard
        form={form}
        source={{ ...source, levelX2: 60 } as OwnedPokemon}
        ivs={ivs}
        trainerLevel={20}
      />,
    );
    const text = container?.textContent ?? '';
    expect(text).toContain('L30 → L30');
    expect(text).not.toContain('Raises it to');
  });
});
