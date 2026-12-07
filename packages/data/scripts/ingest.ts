/**
 * The scheduled job. One source failing must not empty the app, so the refresh
 * writes the fixtures it got and the build records per-source freshness. If
 * PvPoke itself is down, the previous fixtures remain in place and the bundle
 * is rebuilt from them with the old timestamp, which the UI shows as stale.
 */
import { refreshFixtures } from './refresh-fixtures.js';
import { buildAndWrite } from '../src/pipeline.js';

try {
  await refreshFixtures();
} catch (error) {
  console.error(`Upstream refresh failed; rebuilding from the last good fixtures: ${String(error)}`);
}

const result = buildAndWrite();
console.log(
  JSON.stringify(
    {
      version: result.bundle.meta.version,
      builtAt: new Date(result.bundle.meta.builtAt).toISOString(),
      counts: result.bundle.meta.counts,
      gzipBytes: result.gzipBytes,
      sources: result.bundle.meta.sources,
      changelog: result.bundle.meta.changelog ?? [],
    },
    null,
    2,
  ),
);
