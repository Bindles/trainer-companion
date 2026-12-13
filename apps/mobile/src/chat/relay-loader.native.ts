/**
 * Native entry for the lazy relay client. Import order matters: Hermes has no
 * full URL implementation, and @supabase/realtime-js builds its socket URL
 * with `new URL`. The polyfill must run before the Supabase chunk evaluates.
 *
 * Metro resolves this file for Android/iOS; web and tests use relay-loader.ts.
 */
import 'react-native-url-polyfill/auto';

export { createRelayClient } from './relay-create';
