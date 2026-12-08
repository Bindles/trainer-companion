import type { Catalogue } from '@pt/engine';
import { createIndexedDbStore, hasIndexedDbBackend } from './idb';
import { createMemoryRepository } from './memory';
import type { Repository, RepositoryOptions } from './types';

export async function createRepository(bundle: Catalogue, options?: RepositoryOptions): Promise<Repository> {
  const store = await createIndexedDbStore({ onFallbackConflict: options?.onFallbackConflict });
  if (!store && hasIndexedDbBackend()) {
    throw new Error('Local database is unavailable. Close other tabs and reload the app.');
  }
  return createMemoryRepository(bundle, { seedDemo: true, store: store ?? undefined, ...options });
}

export { readRecoverableState } from './idb';
export type { Repository } from './types';
