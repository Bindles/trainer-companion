import type { Catalogue } from '@pt/engine';
import { createMemoryRepository } from './memory';
import { createSqliteRepository } from './sqlite.native';
import type { Repository } from './types';

export async function createRepository(bundle: Catalogue): Promise<Repository> {
  try {
    return await createSqliteRepository(bundle);
  } catch (error) {
    console.warn('SQLite unavailable; falling back to an in-memory store for this session.', error);
    return createMemoryRepository(bundle, { seedDemo: false });
  }
}

export type { Repository } from './types';
