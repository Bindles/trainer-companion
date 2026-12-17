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
     * the relay-backed Team Up board), which measured 408.3 KiB gzip. Raised to
     * 440 for the follow-up delivery (guided phone migration, local moderation,
     * share cards and local metrics), which measured 429.3 KiB gzip. The 9
     * December startup pass measures 432.0 KiB after moving non-startup code
     * behind lazy boundaries. Raised to 446 for the public /blog page, which
     * renders the repository posts from the lazy rest chunk and measures 443.2
     * KiB gzip in total. Raised to 449 for Pro box history and undo (the local
     * log, store wiring and Box/Pokémon history cards), which measures 447.9 KiB
     * gzip in total. Raised to 452 for Pro custom alert rules and static party
     * share pages, which measure 450.5 KiB gzip in total. Lowered to 436 after
     * bundling the native-only URL polyfill out of the web auth loader, shimming
     * the unused Supabase Storage and Functions SDKs, and dropping the legacy
     * regenerator-runtime shim from tesseract.js; the v1.0.2 release gate measures
     * 430.7 KiB gzip in total and the lazy auth chunk measures 47.3 KiB. The
     * tree after v1.0.2 (Roadmap 1.0 parity tools and flares) measures 433.8 KiB
     * gzip, 2.2 KiB under the cap. The v1.1 local parity pass (raid groups, DM
     * rooms, catch cards and local feed, favourite marks and compare) measures
     * 440.6 KiB gzip across 16 chunks. Adding the evolution tree and CP preview
     * measures 443.7 KiB gzip, under 444. The v1.1.0 release adds the v1.1.0
     * blog post (raw Markdown inlined in the lazy rest chunk) and measures
     * 446.6 KiB gzip across 16 chunks, so the cap is 448.
     */
    totalJsGzipKib: 448,
    /** The largest single app JS chunk: one oversized chunk still blocks first paint. */
    largestJsGzipKib: 384,
  },
  native: {
    /**
     * Hermes bytecode exported for Android and iOS, in decimal MB. Native ships
     * one release bundle per platform, so this is the download-size gate for app
     * code. The caps are the measured current artifacts plus ~10 KB of platform
     * jitter, rounded up to 0.01 MB. The follow-up delivery (migration,
     * moderation, share cards, metrics and account lifecycle) measured Android
     * 4,185,298-byte HBC / 3,032,879-byte JS and iOS 4,178,425 / 3,024,841, so
     * the gate was 4.20/3.04. The community relay (default endpoint, device
     * quotas, local-only mode and public warnings) measured Android 4,212,597 /
     * 3,046,009 and iOS 4,200,318 / 3,037,994, so the gate became 4.22/3.06.
     * PLAN-100 wave 1 (Quick Find recents, no-result paths, accessible UI fixes
     * and the import guard) measured Android 4,227,478 / 3,051,491 and iOS
     * 4,214,380 / 3,043,300, so the gate is 4.24/3.06. The relay setup measured
     * 4,084,888/2,955,920 at 4.09/2.97; the 1.0 social screens were
     * 4,051,848/2,934,551 at 4.06/2.94; earlier gates were 3.82/2.76 (Quick Find
     * + checklist) and 3.79/2.73. Box history, custom alert rules and static
     * party share pages measure Android 4,280,300 / 3,086,412 and iOS
     * 4,262,183 / 3,078,217, so the gate became 4.29/3.10. Shimming the unused
     * Supabase Storage and Functions SDKs in Metro measures Android 4,143,933 /
     * 3,044,859 and iOS 4,132,126 / 3,036,664 on the v1.0.2 release gate, so the
     * gate became 4.16/3.06. The tree after v1.0.2 (Roadmap 1.0 parity tools
     * and the flare countdown, Copy code button and 10 HP floor fix) measures
     * Android 4,161,523 / 3,058,683 and iOS 4,148,608 / 3,050,488. That is
     * measured current artifacts plus ~10 KB of platform jitter, rounded up to
     * 0.01 MB, so the gate became 4.18/3.07. The v1.1 local parity pass
     * measures Android 4,206,267 / 3,089,862 and iOS 4,193,524 / 3,081,663,
     * which set 4.22/3.10. The evolution catalogue fields, tree and CP preview
     * measure Android 4,249,104 / 3,148,025 and iOS 4,235,779 / 3,139,826;
     * measured artifacts plus ~10 KB of jitter still fit 4.26/3.16. The v1.1.0
     * release (version and release notes) measures Android 4,249,681 / 3,148,774
     * and iOS 4,236,132 / 3,140,575, still inside 4.26/3.16.
     */
    hbcMegabytes: 4.26,
    /** Minified JS emitted with `--no-bytecode`, in decimal MB. */
    jsMegabytes: 3.16,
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
     * Native Web dominate the 188.6 KiB entry. `experiments/trainer-now` measures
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
