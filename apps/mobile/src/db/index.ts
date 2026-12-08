import type { Catalogue } from '@pt/engine';
import { createMemoryRepository } from './memory';
import { readPersisted, type Persisted } from './storage';
import type { Repository, RepositoryOptions } from './types';

export function createRepository(bundle: Catalogue, options?: RepositoryOptions): Promise<Repository> {
  return createMemoryRepository(bundle, { seedDemo: true, ...options });
}

export async function readRecoverableState(): Promise<Persisted | null> {
  return readPersisted();
}

export type { Repository } from './types';
