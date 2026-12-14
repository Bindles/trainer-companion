# Performance — the 7× / 4× target

Status: 13 December 2026. This records an attempt to reach **7× faster** and
**4× lighter** startup. The target was not reached. No result here is claimed as delivered.

## Target and floor

The measured starting point on the fixed profile (1.6 Mbps, 150 ms RTT, 4× CPU,
cold cache) was **3,644 ms** to app-ready with **192.6 KiB** of startup app JS
and **255.3 KiB** total including the catalogue.

- **7× faster** means **~520 ms** app-ready.
- **4× lighter** means **~48 KiB** of startup app JS, or **~109 KiB** of total
  web JS.

The network alone rules out 7×. At 1.6 Mbps, 192.6 KiB takes **963 ms** before
parse, React or any CPU work. The full 255.3 KiB takes **1,276 ms**. A 520 ms
app-ready is below the transfer floor unless startup JS falls below roughly
102 KiB and the CPU work becomes near zero.
The static boot shell paints in about 316–456 ms, but it is not the usable app; counting
its paint as app-ready would be a fake win.

4× lighter is below the UI stack. The entry chunk is already 192.4 KiB; React
DOM, React Native Web, the app store and Today cannot fit in 48 KiB. Native is
4.23 MB HBC; one quarter is 1.06 MB, below the Expo/Hermes runtime. Reaching
either number needs a different shell or stack, not a normal optimization.

## What changed

| Change | Result |
|---|---|
| Quick Find index reused for the same catalogue and language | Committed benchmark (`bun scripts/bench-quick-find.ts`): first build **4.40 ms**; cached reopen **<0.001 ms**; same 1,684-item index. A cold first run measured 22.17 ms. The 14,654× figure applies to reopen only. |
| Today event checklists built only when the lower cards render | Removes work from the first render for a large box. No startup number is claimed; the measured startup box is empty. |
| OCR profile deferral | Tried, then reverted: it gave no reliable win and a scan could use the bundled profiles before the cache arrived. The startup path still waits for the cached set. |
| Counter check rewritten as one box pass plus a move-type set | Measured **slower** (0.5 ms old, 2.4 ms new on 2,000 box × 20 bosses) because the old check exits on the first counter. **Reverted.** |

After restoring profile readiness, two idle runs measured **2,426** and **2,338 ms**
cold, with **295** and **286 ms** repeat. Earlier runs on a busier machine were
3,570 / 711 ms and 3,644 / 585 ms. The spread is about 35%, so this pass does
not claim a reliable startup speedup, and it is not 7×.

## What would be needed

1. **A real lite startup**: render Today from a small pre-parsed startup slice,
   then load forms, moves and the rest of the store. This is the only path that
   could plausibly reach 2–3× cold; that is a hypothesis, not a measurement. 7×
   still needs a much smaller shell.
2. **Split the catalogue**: ship meta, bosses and events for Today, and load the
   1,600-form catalogue after the first screen. It also cuts parse and memory.
3. **Move indexing off the main thread**: a worker for the catalogue and Quick
   Find keeps the first paint responsive, but does not cut transfer.
4. **Leave React Native Web on web**: a native DOM shell removes most of the
   192 KiB entry. It is a product rewrite, not a safe optimization.
5. **Native size**: a 4× cut needs a smaller runtime or a different native
   stack; tree-shaking cannot remove Expo/Hermes.

Until one of those is chosen, the honest status is: Quick Find reopen is much
faster; startup is unchanged within noise; the 7× / 4× target remains a north
star, not a delivered result.
