/** One definition of the optional auth chunk for the build and budget check. */
import { extname } from 'node:path';

export const SCRIPT_EXTENSIONS = ['.js', '.mjs', '.cjs'] as const;
export const AUTH_MARKER = /gotrue|supabase-js/;

export function hasScriptExtension(path: string): boolean {
  return SCRIPT_EXTENSIONS.some((extension) => path.endsWith(extension));
}

/**
 * The Supabase client is identified by its GoTrue code, not by a Vite chunk
 * name. If the bundle is renamed or split, the content marker still catches it.
 */
export function isOptionalAuthChunk(path: string, source: string): boolean {
  return extname(path) !== '' && hasScriptExtension(path) && AUTH_MARKER.test(source);
}
