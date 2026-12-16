/**
 * Web and test entry for the lazy Supabase client. Browsers already provide
 * URL and URLSearchParams; the native loader installs the React Native
 * polyfill before the shared client module evaluates.
 */
export { loadSupabaseClient } from './supabase-client';
