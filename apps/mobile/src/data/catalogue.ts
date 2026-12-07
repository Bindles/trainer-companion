import type { Catalogue } from '@pt/engine';
import rawBundle from '../../assets/bundle.v1.json';

/**
 * Native keeps the catalogue inside the Metro bundle: a release `.hbc` is one
 * file, so splitting it out would add a fetch without shrinking the bundle.
 * The web build resolves `catalogue.web.ts` instead.
 */
const bundle = rawBundle as unknown as Catalogue;

export async function loadCatalogue(): Promise<Catalogue> {
  return bundle;
}
