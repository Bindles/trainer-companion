# Auto IV: no-screenshot capture

Auto IV is the default scan entry point. It watches changed frames in memory,
saves a high-confidence read straight to the Box, and opens the normal confirm
screen only when a read is ambiguous. Screenshot import remains available under
**Photo import · Auto IV fallback** for batches of up to 30 images.

The browser build uses the real Tesseract OCR model and `getDisplayMedia` to
read a shared game window, with the same auto-save rules as native. The native
paths below use ML Kit and Vision so capture works while the game is in front.

## OCR pipeline

Every path reads the smallest useful part of the frame:

- Browser: one Tesseract worker (local WASM, no network) OCRs only the top
  header strip (`x 2–78%`, `y 8–38%`) scaled to at most 720 px wide. The map,
  buttons and the rest of the phone screen never reach the model.
- The tuned strip is the fast path. If it finds no CP, one wider pass
  (`y 3–50%`) locates the header, and the crop is re-derived from the CP, name
  and Appraise anchors and cached for that aspect ratio. A changed layout
  simply misses CP and re-discovers the anchors; split-screen, notches and
  different phone proportions no longer depend on one hard-coded y.
- A tight CP strip is read only when the header CP is below 93% confidence. It
  follows the recognised CP token when one exists, so verification works
  wherever the header sits. A tiny local classifier reads the digits first; if
  it is unavailable or below 85% confidence, the old single-line Tesseract
  verification (`CP0123456789` whitelist, black-on-white pass) still runs as
  the fallback. Euro/`GP` glyph confusions are normalised back to `CP`.
- The CP classifier is a 16×24→32→11 int8 MLP trained only on synthetic
  glyph renders from Noto Sans, Montserrat Bold and Open Sans Bold (OFL). It
  has ten digit classes plus one `CP`-label/junk class, so the leading `C` and
  `P` cannot be read as 0 or 9. A disagreeing classifier and header force
  review; low confidence falls back to Tesseract and then the confirm screen.
  Cross-font held-out accuracy (510 glyphs per font) is **98.63%** Noto Sans,
  **98.82%** Montserrat and **99.80%** Open Sans. Footless-1 and block-flag
  augmentation keep a font like Montserrat, whose `1` has no foot, from being
  read as `7`. The 98% gate is asserted by
  `apps/mobile/test/cpDigits.test.ts`. Regenerate with
  `npm run train:cp-classifier -- /path/NotoSans.ttf /path/Montserrat-Bold.ttf /path/OpenSans-Bold.ttf`.
  No font binaries or real screenshots are committed.
- Bars use 240 horizontal samples. Each column is scored for luminance and
  saturation, and a saturated but dim fill is boosted toward the threshold
  without letting a white glare row win. Each column takes the median of a
  three-row vertical window (a percentile read, not a single brightest pixel),
  so a lone glint is discarded, then the edge is interpolated between the last
  lit sample and the next one. That survives 720 px screens, rounded caps, dim
  panels, coloured fills and a few pixels of layout jitter.
- Species is checked against the numbers before a save. If a near-identical
  name (within 15 points) also produces a legal level for the same CP and all
  three bars, the read becomes `species_ambiguous` and waits for review instead
  of auto-saving the more talkative name.
- Live capture hands the frame canvas straight to OCR. It no longer encodes a
  PNG data URL and decodes it again just to crop the header.
- Native ML Kit/Vision uses the same header crop for text and its existing
  peak-row bar sampling plus edge interpolation; the tiny bar/CP core is shared
  by the Android module, the iOS module and the broadcast extension.
- The OCR language follows the app language by default. With **Detect
  Japanese/English automatically** on, the browser retries the header once with
  the other Tesseract pack when the first pass sees kana or only low-confidence
  Latin. Native screenshot import does the same through the other ML Kit /
  Vision language; the Android Auto IV service retries with the Japanese
  recognizer when the Latin pass returns kana/kanji or no text.

## Android

`AutoIvService` uses a **MediaProjection** token, granted once from the normal
system screen-capture dialog. It runs as a `mediaProjection` foreground service
with a low-importance control notification. There is no overlay and no
accessibility service.

1. Tap **Start auto IV**. Grant the Android screen-capture dialog once.
2. Switch to Pokémon GO and open the appraisal screen. The service keeps
   sampling changed frames (about one OCR read per 1.1 s) with no further taps.
3. A high-importance result notification appears for each new appraisal. The
   app also drains the result queue when it returns to the foreground, so a
   confident read is saved even if the banner is missed.
4. Tap the banner (or **Read now**) to review. Confident reads save
   automatically; ambiguous reads open the confirm screen.

The JS panel also exposes **Read now** for split-screen testing; it reads
whatever is visible, including Trainer Companion itself. Continuous watching is
the normal path.

Requirements and limits:

- `POST_NOTIFICATIONS` on Android 13+; the app asks before starting.
- `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_MEDIA_PROJECTION` are declared in
  the module manifest. The service type is `mediaProjection`.
- The projection token is per session. Force-stop, reboot, or revoking the
  permission ends it; start Auto IV again.
- Battery optimisations on some OEM builds may kill the foreground service.
  The control notification shows whether it is still alive.
- The projection stays attached until you stop the service. There is no video
  recording, frame cache or image file output; frames are recycled after OCR.
- Results are queued (up to 20) in local preferences so the app can drain them
  after a notification tap or when it becomes active.

Implementation: `modules/vision-ocr/android/.../AutoIvService.kt`,
`AutoIvScanner.kt`, and the `autoIv*` methods in `VisionOcrModule.kt`.

## iOS

The iOS route is a **ReplayKit Broadcast Upload Extension**. The extension
receives sample buffers from the system broadcast, processes at most one frame
every 1.2 seconds, and stops unless the appraisal anchors are present. It
appends each unique compact JSON result to a coordinated queue (up to 20) in the
shared App Group and posts a local notification. The app drains that queue on
foreground or notification tap and opens the review screen for ambiguous reads.

The target is generated automatically by
`apps/mobile/plugins/withAutoIvBroadcast.js`, registered in `app.json`. It runs
on every Expo prebuild, including EAS Build, so there is no manual Xcode target
step:

- copies `SampleHandler.swift`, `Info.plist` and the extension entitlements into
  the generated `ios/AutoIvBroadcast/` folder;
- creates the `AutoIvBroadcast` app-extension target with bundle identifier
  `<app bundle id>.AutoIvBroadcast` and the app's deployment target;
- adds `SampleHandler.swift` to the extension's Sources phase and links
  ReplayKit, CoreMedia, CoreVideo, CoreImage, Vision and UserNotifications;
- adds the `.appex` to the app's **Embed App Extensions** copy phase with
  `RemoveHeadersOnCopy`, and makes the app target depend on the extension;
- adds `group.com.trainercompanion.app` to both the app and extension
  entitlements.

Regenerate the project after pulling a change to the plugin or extension source:

```sh
cd apps/mobile
npx expo prebuild --clean --platform ios
npx expo run:ios
```

The generated `ios/` folder is disposable and should not be edited by hand. The
source of truth is
`modules/vision-ocr/ios/AutoIvBroadcast/`; `AUTO_IV.md` and the plugin are the
only files to change when the target needs different settings.

Signing is still an Apple Developer/EAS concern: the App Group
`group.com.trainercompanion.app` must exist for the app identifier, and the
provisioning profile must cover the `.AutoIvBroadcast` extension. Automatic
signing in Xcode or EAS credentials sync handles this once the plugin has
generated the target.

On a device:

1. Tap **Start screen broadcast**, choose **Trainer Companion Auto IV** in the
   system picker, then switch to Pokémon GO. The red recording indicator is
   expected. Stop the broadcast from that indicator.
2. Allow notifications for Trainer Companion; the extension cannot ask for
   permission itself.

Implementation: `modules/vision-ocr/ios/VisionOcrModule.swift` (picker, App Group
pack/result bridge) and `modules/vision-ocr/ios/AutoIvBroadcast/SampleHandler.swift`.

## Profiles, calibration and failure capture

Screen profiles (crop regions, bar geometry) are bundled with the app and can
be overridden without an app update:

- Set `EXPO_PUBLIC_OCR_PROFILES_URL` to an HTTPS endpoint that serves a
  `ScanProfileSet`. **Data and storage → OCR accuracy → Check for profile
  updates** fetches it once; scanning never waits on the network.
- The response is validated with `parseProfileSet`. Malformed JSON, an HTTP
  error, a non-HTTPS URL or a `publishedAt` older than the cached set is
  rejected. The last good set stays cached offline and the bundled set is the
  final fallback.
- The cache lives in native `expo-file-system` or web `localStorage`; no server
  or account is involved.

The browser harness reports recommended abstention thresholds from labelled
runs. For CP, species and IV it finds the lowest confidence threshold that
reaches the requested precision (98% by default) with enough support, and
reports a predicted-vs-observed reliability curve. These are recommendations in
the downloaded report, not silent threshold changes: labelled real-device data
is still the gate before scanner constants move.

**Keep failed reads for calibration** is off by default. When on, a rejected or
ambiguous read stores at most 20 local records containing the OCR tokens and a
header-only JPEG crop — never the full screenshot. **Data and storage → OCR
accuracy** shows the count, exports the queue as JSON for labelling, and clears
it. "Delete all local data" also clears the queue.

## Result contract

Both native paths queue the same compact shape consumed by
`apps/mobile/src/auto/autoScan.ts`:

- form id and localized names
- CP, level, ATK/DEF/STA
- three bar fills and confidence
- `savable: true` only after a unique CP/IV/level solution

`parseAutoScanResult` rejects malformed native JSON. Native code never sends a
Pokémon, spends dust, or writes to the box.

## Pack

`npm run build:auto-pack` regenerates the 1,623-form, 207 KB native solver pack
from the current catalogue:

- `modules/vision-ocr/android/src/main/assets/auto-iv-pack.json`
- `modules/vision-ocr/ios/Resources/auto-iv-pack.json`

Run it after a bundle update, then rebuild the native app. The iOS app copies
the pack into the App Group when Auto IV is started, replacing any previous
copy, so an app update cannot leave the extension on stale CPM or species data.
The extension reads it from the App Group.

## Why this is lightweight

- Android: continuous MediaProjection is throttled to a changed frame every
  1.1 s, excludes static frames with a cheap fingerprint, and never records.
- iOS: the system broadcast is throttled to 1.2 s and OCR only runs on changed
  appraisal-looking frames; duplicate solutions are suppressed for 30 s.
- Frames are processed in memory and discarded. Nothing is uploaded; only a
  sub-kilobyte JSON result is retained for review.
- The full scanner stays in TypeScript. Native duplicates only the small CP
  solver needed to put a line in a notification.

## Accuracy gate

The browser harness has a permanent, local-only gate at `/ocr-bench.html`:

```sh
npm --workspace @pt/mobile run web
# open http://localhost:3000/ocr-bench.html
```

Choose a folder of appraisal screenshots and an optional `labels.json`:

```json
{
  "screen-01.png": { "cp": 3199, "formId": "garchomp", "ivs": { "atk": 15, "def": 14, "sta": 13 } }
}
```

Missing fields are not scored. The report covers CP exact/off-by-one/wrong, the
species confusion matrix, 16×16 IV confusion per stat, full exact reads,
auto-save precision and recall, avg/p50/p95 timing, recommended abstention
thresholds and a reliability curve per field. Files stay in the tab; nothing is
uploaded, and the JSON report can be downloaded for a release note.

Bar and CP math is pinned across runtimes by
`modules/vision-ocr/test/ocr-parity.json`: the same fixtures run in the
TypeScript tests, the Android JVM unit test and a small Swift executable. The
`native` GitHub workflow prebuilds both apps, compiles Kotlin (including the
unit test) and Swift, builds the iOS app plus Auto IV extension, and runs the
parity checks.

## Performance and accuracy

A generated battle corpus of 60 screens covered 750×1334 through 1440×3200,
both iOS and Android bar layouts, 3–4 digit CP, six text colours, four bar
colours, panel contrast changes, PNG plus JPEG q82, and mild blur. On the final
browser pipeline:

- CP, species, IVs, full exact read and savable: **100%** (60/60)
- p50 **112 ms**, p95 **147 ms**, average **114 ms** per screenshot
- the old full-page path was p50 217 ms and 91.7% savable on the first 24 images

These are synthetic renders, not real Pokémon GO captures. The 200-screenshot
real-device gate still applies before shipping.

Screenshot import on native asks the picker for file URIs only, then reads one
file at a time inside the OCR loop. A 30-shot batch therefore holds at most one
image source in JS memory, not thirty.

## Not verified in this workspace

- No Android or iOS native build was produced. Kotlin and Swift have not been
  compiled on this host.
- The iOS config plugin was validated against a clean generated Xcode project:
  target, Sources/Frameworks phases, embedded `.appex`, target dependency, build
  settings, Info.plist and App Group entitlements were checked with the `xcode`
  parser and a plist parser. Xcode itself was not run here.
- App Group signing and provisioning need a Mac/Xcode or EAS build.
- Real notification banners, screen-capture permission dialogs and two-device
  flows cannot be exercised in the browser harness.
- The local host has no Android SDK or Xcode. Public CI now compiles Android and
  the iOS simulator, including the Auto IV extension; that is the compile proof.
  The signed-build and real-device checks are still open.
- The native header/bar changes were not compiled or run on a device. Their
  coordinates mirror the browser pipeline that passed the 60-screen corpus;
  the 200-screenshot real-device gate still applies before shipping.
- The CP classifier was trained on synthetic glyphs from three OFL fonts, not on
  Pokémon GO captures. Its held-out fonts are a font-generalisation check, not
  a game-font check; a real CP-strip corpus still needs to confirm the 98%
  target before the classifier replaces Tesseract unconditionally.
- Tier 2 profile refresh, failure capture and calibration were unit-tested with
  in-memory storage and fake HTTP responses. No real profile endpoint, local
  failure export on a device, or labelled real-device calibration run exists in
  this workspace.
