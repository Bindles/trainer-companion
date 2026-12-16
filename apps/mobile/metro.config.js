/**
 * Metro has to resolve the workspace packages (@pt/engine, @pt/data, …), which
 * ship TypeScript source with NodeNext-style specifiers: `export * from
 * './types.js'` sits next to `types.ts`. TypeScript and Vite rewrite that
 * extension; Metro does not, so the native bundle fails on the first package
 * import. Retry a relative `.js` specifier without its extension and let
 * Metro's own sourceExts pick the `.ts`/`.tsx` file.
 */
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Supabase Auth, cloud backup and Realtime do not use the Storage or Functions
// SDKs. The umbrella client still requires both, so resolve them to tiny stand
// ins and keep those unused packages out of the native bundle. The web build
// does the same through Vite aliases that point at the matching .mjs shims.
const supabaseShims = {
  '@supabase/storage-js': require.resolve('./shims/supabase-storage-shim.cjs'),
  '@supabase/functions-js': require.resolve('./shims/supabase-functions-shim.cjs'),
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (Object.prototype.hasOwnProperty.call(supabaseShims, moduleName)) {
    return { type: 'sourceFile', filePath: supabaseShims[moduleName] };
  }
  if (moduleName.startsWith('.') && moduleName.endsWith('.js')) {
    try {
      return context.resolveRequest(context, moduleName.slice(0, -3), platform);
    } catch {
      // A real `.js` file: fall through to the unmodified specifier.
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
