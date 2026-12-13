import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { catalogueBrotli } from './plugins/cataloguePayload';
import { serviceWorker } from './plugins/serviceWorker';

/**
 * This is a development harness, not the shipping app. The shipping app is the
 * Expo/Metro build in index.js. Vite + react-native-web exists so every screen
 * can be reviewed in a browser without an emulator, and it resolves the same
 * platform-suffixed modules Metro does.
 */
export default defineConfig(({ mode }) => {
  // Expo exposes EXPO_PUBLIC_* values to the Metro bundle. The browser harness
  // needs the same public values defined explicitly for Vite's replacement pass.
  const env = loadEnv(mode, process.cwd(), '');
  const freebuffAuth = env.EXPO_PUBLIC_FREEBUFF_AUTH ?? (mode === 'freebuff' ? '1' : '');
  return {
    // Web-only assets live outside `public/`, which Expo copies wholesale into
    // native export output. Vite still serves and copies `/ocr/*` from here.
    publicDir: 'web',
    plugins: [react(), catalogueBrotli(), serviceWorker()],
    resolve: {
      alias: {
        'react-native': 'react-native-web',
      },
      extensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
    },
    define: {
      // Production was shipping with React Native's dev-only branches enabled.
      __DEV__: JSON.stringify(mode !== 'production'),
      global: 'globalThis',
      'process.env.EXPO_PUBLIC_SUPABASE_URL': JSON.stringify(env.EXPO_PUBLIC_SUPABASE_URL ?? ''),
      'process.env.EXPO_PUBLIC_OCR_PROFILES_URL': JSON.stringify(env.EXPO_PUBLIC_OCR_PROFILES_URL ?? ''),
      'process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
        env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      ),
      'process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY': JSON.stringify(env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''),
      'process.env.EXPO_PUBLIC_COMMUNITY_RELAY_URL': JSON.stringify(env.EXPO_PUBLIC_COMMUNITY_RELAY_URL ?? ''),
      'process.env.EXPO_PUBLIC_COMMUNITY_RELAY_KEY': JSON.stringify(env.EXPO_PUBLIC_COMMUNITY_RELAY_KEY ?? ''),
      'process.env.EXPO_PUBLIC_FREEBUFF_AUTH': JSON.stringify(freebuffAuth),
    },
    optimizeDeps: {
      esbuildOptions: {
        resolveExtensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
        loader: { '.js': 'jsx' },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      allowedHosts: ['.style.dev', '.agent37.app'],
    },
  };
});
