import { Platform } from 'react-native';

export * from './freebuff-session';

/**
 * The hosted web build opts into the Worker-backed auth routes at build time.
 * Native and the plain Vite harness keep the existing local/Supabase path.
 */
export const freebuffAuthConfigured =
  Platform.OS === 'web' && process.env.EXPO_PUBLIC_FREEBUFF_AUTH === '1';
