/**
 * Native entry for the lazy Supabase client. Hermes has no full URL
 * implementation, and @supabase/realtime-js builds its socket URL with
 * `new URL`. The polyfill must run before the shared client module evaluates.
 *
 * Metro resolves this file for Android/iOS; web and tests use loader.ts.
 */
import 'react-native-url-polyfill/auto';

export { loadSupabaseClient } from './supabase-client';
