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

config.resolver.resolveRequest = (context, moduleName, platform) => {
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
