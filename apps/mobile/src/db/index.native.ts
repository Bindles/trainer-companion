import type { Catalogue } from '@pt/engine';
import type { Persisted } from './storage';
import { createMemoryRepository } from './memory';
import { createSqliteRepository } from './sqlite.native';
import type { Repository, RepositoryOptions } from './types';

export async function createRepository(_bundle: Catalogue, _options?: RepositoryOptions): Promise<Repository> {
  try {
    return await createSqliteRepository(_bundle);
  } catch (error) {
    console.warn('SQLite unavailable; falling back to an in-memory store for this session.', error);
    return createMemoryRepository(_bundle, { seedDemo: false, ..._options });
  }
}

export async function readRecoverableState(): Promise<Persisted | null> {
  return null;
}

export type { Repository } from './types';
