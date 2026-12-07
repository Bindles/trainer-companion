import * as SecureStore from 'expo-secure-store';
import { createChunkedStorage } from './chunked-store';

/**
 * Native session storage. Supabase refresh tokens are bearer credentials, so
 * they belong in the OS keychain rather than an unencrypted app file. Values
 * are chunked below SecureStore's per-item ceiling; a rejected write is
 * best-effort and leaves the in-memory session usable until the next launch.
 */
export const authStorage = createChunkedStorage(SecureStore);
