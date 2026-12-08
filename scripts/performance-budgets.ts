/**
 * Performance budgets enforced in CI by `perf:budget` (web), `perf:native`
 * (native HBC/JS) and `perf:startup`.
 *
 * Baseline when these were set: 364 KiB total app JS, 357 KiB largest chunk,
 * 83 KiB catalogue. Feature work may not silently raise them; if a change is
 * deliberately heavier, raise the number in the same commit and say why in the
 * pull request. A budget that fails on a one-line change gets deleted, so the
 * headroom is deliberate rather than zero.
 */
export const PERFORMANCE_BUDGETS = {
  web: {
    /**
     * App JS under apps/mobile/dist, excluding the lazy OCR runtime in dist/ocr.
     * Raised from 400 for the 1.0 social release (Trainer Network, Meetups and
     * the relay-backed Team Up board), which measured 408.3 KiB gzip.
     */
    totalJsGzipKib: 420,
    /** The largest single app JS chunk: one oversized chunk still blocks first paint. */
    largestJsGzipKib: 384,
  },
  native: {
    /**
     * Hermes bytecode exported for Android and iOS, in decimal MB. Native ships
     * one release bundle per platform, so this is the download-size gate for app
     * code. The caps are the measured current artifacts plus ~10 KB of platform
     * jitter, rounded up to 0.01 MB. The 1.0 social screens measured Android
     * 4,040,724-byte HBC / 2,929,912-byte JS, so the gate is 4.06/2.94. Earlier
     * gates were 3.82/2.76 (Quick Find + checklist) and 3.79/2.73; the issue's
     * 3.78/2.66 were the older baseline.
     */
    hbcMegabytes: 4.06,
    /** Minified JS emitted with `--no-bytecode`, in decimal MB. */
    jsMegabytes: 2.94,
  },
  catalogue: {
    /** apps/mobile/assets/bundle.v1.json, the data every install carries. */
    gzipKib: 100,
    /** The brotli twin the host serves for the hashed payload. */
    brotliKib: 70,
  },
  startup: {
    /**
     * Cold first contentful paint in headless Chromium: 1.6 Mbps down, 150 ms
     * RTT, 4× CPU and an empty HTTP cache. This is now the static boot shell's
     * paint, not the React tree; app-ready is gated separately. Measured, not
     * estimated, by `scripts/measure-startup.ts`; CI installs the browser for it.
     */
    coldFcpMs: 1_000,
    /**
     * Cold React shell + catalogue + repository ready, measured on the same run.
     * This is the current full-app floor, not the ceiling: React DOM + React
     * Native Web dominate the 207 KiB entry. `experiments/trainer-now` measures
     * the dedicated one-screen shell at ~0.6 s cold with 27 KiB total. The
     * enforced number is a regression guard around the observed 2.9–5.1 s
     * range on a throttled runner, not a claim that this is the target.
     */
    coldAppReadyMs: 5_000,
    /** App JS (gzip, excluding the OCR runtime and the sw.js update check) downloaded before the first screen. */
    coldJsTransferKib: 230,
    /** Everything downloaded before the first screen, including the brotli catalogue payload. */
    coldTransferKib: 300,
    /** Once the service worker has precached the build, a repeat visit downloads no app JS at all. */
    repeatJsTransferKib: 0,
    /** The repeat paint still parses and runs the app, so this only catches the precache being lost. */
    repeatFcpMs: 800,
    /**
     * Repeat app-ready; the catalogue and repository should come from local
     * storage. Observed medians are ~0.6–1.5 s because the service worker
     * still rehydrates every screen chunk; the Lite shell's repeat is ~0.2 s.
     */
    repeatAppReadyMs: 1_800,
    /**
     * Decoded CacheStorage footprint after the service worker warms, including
     * the catalogue. This is not wire transfer: the browser fetches compressed
     * assets and stores the decoded bodies. It catches a large chunk joining
     * the precache without affecting the startup window.
     */
    precacheKib: 2_000,
  },
  scanner: {
    /**
     * 30 clean screenshots through the full scan pipeline (species match, CP,
     * bars, solver), p95 over 10 runs. The pre-optimization batch was ~690 ms;
     * this gate keeps the prepared-name and bar-prefilter wins from silently
     * disappearing.
     */
    batch30P95Ms: 500,
    /**
     * The browser-facing path: 30 screenshots through `scanOcrResult`, which
     * scans both layout variants instead of stopping at the first clean one.
     * Same p95 over 10 runs, so a regression in layout selection is caught too.
     */
    activity30P95Ms: 500,
  },
  engine: {
    /** Build a party from a 2,000-Pokémon box; p95 over 30 runs. */
    partyP95Ms: 150,
    /** 10,000 full move-cycle evaluations. */
    moveCycles10kMs: 1_500,
    /** 10,000 time-to-win evaluations. */
    ttw10kMs: 1_500,
  },
} as const;
