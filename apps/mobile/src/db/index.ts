import type { Catalogue } from '@pt/engine';
import { createMemoryRepository } from './memory';
import type { Repository } from './types';

export function createRepository(bundle: Catalogue): Promise<Repository> {
  return createMemoryRepository(bundle, { seedDemo: true });
}

export type { Repository } from './types';
