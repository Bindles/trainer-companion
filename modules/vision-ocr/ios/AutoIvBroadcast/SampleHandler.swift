import CoreGraphics
import CoreImage
import CoreMedia
import CoreVideo
import Foundation
import ReplayKit
import UserNotifications
import Vision

/**
 * A deliberately small broadcast processor. It does not record, buffer or
 * upload video: it samples at most one frame every 1.2 seconds, exits unless the
 * appraisal anchors are present, and keeps only a compact JSON result.
 *
 * The extension runs in its own process, so the CP solver is intentionally
 * duplicated here. The full scanner remains the authority when the app opens.
 */
final class SampleHandler: RPBroadcastSampleHandler {
  private let appGroup = "group.com.trainercompanion.app"
  private let ciContext = CIContext(options: [.useSoftwareRenderer: false])
  private var lastProcessed = 0.0
  private var lastStatusAt = 0.0
  private var lastKey = ""
  private var lastKeyAt = 0.0
  private var cachedPack: Pack?
  private var cachedIndex: [String: PackForm] = [:]

  override func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {
    writeStatus()
  }

  override func processSampleBuffer(_ sampleBuffer: CMSampleBuffer, with sampleBufferType: RPSampleBufferType) {
    guard sampleBufferType == .video else { return }
    let now = Date().timeIntervalSince1970
    guard now - lastProcessed >= 1.2 else { return }
    lastProcessed = now
    if now - lastStatusAt >= 5 {
      lastStatusAt = now
      writeStatus()
    }
    guard let pixel = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    autoreleasepool {
      process(pixel: pixel, now: now)
    }
  }

  override func broadcastFinished() {
    writeStatus(active: false)
  }

  private func process(pixel: CVPixelBuffer, now: Double) {
    let ci = CIImage(cvPixelBuffer: pixel)
    guard let cg = ciContext.createCGImage(ci, from: ci.extent) else { return }

    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = ["en-US", "ja-JP"]
    // The top third holds the species, CP and Appraise label. The bars below
    // are sampled from the full frame, so Vision only has to read this strip.
    request.regionOfInterest = CGRect(x: 0, y: 0.62, width: 1, height: 0.32)
    do {
      try VNImageRequestHandler(cgImage: cg, orientation: .up, options: [:]).perform([request])
    } catch {
      return
    }
    let lines = request.results?.compactMap { $0.topCandidates(1).first?.string } ?? []
    let joined = lines.joined(separator: " ").lowercased()
    // "appraisal" does not contain "appraise", so anchor on the shared stem.
    guard joined.contains("cp"),
          joined.contains("apprais") || joined.contains("アセスメント") else { return }
    guard let pack = loadPack() else { return }
    guard let cp = extractCp(lines) else { return }
    guard let form = findForm(lines: lines) else { return }

    let barYs: [CGFloat] = [0.62, 0.68, 0.74]
    let measures = barYs.map { sampleFill(cg, y: $0) }
    let fills = measures.map { $0.fill }
    // A legitimate 0-IV bar has no fill; require at least one lit track so a
    // non-appraisal frame cannot become a result.
    guard fills.contains(where: { $0 >= 0.03 }) else { return }
    let ivs = measures.map { $0.iv }

    let levels = (2...102).filter {
      cpAtLevel(form: form, ivs: ivs, levelX2: $0, cpm: pack.cpm) == cp
    }
    guard levels.count == 1, let levelX2 = levels.first else { return }

    let key = "\(form.id):\(cp):\(ivs[0]):\(ivs[1]):\(ivs[2]):\(levelX2)"
    if key == lastKey && now - lastKeyAt < 30 { return }
    lastKey = key
    lastKeyAt = now

    let percent = (Double(ivs.reduce(0, +)) / 45.0 * 1000).rounded() / 10
    let result: [String: Any] = [
      "status": "ok",
      "message": "\(form.nameEn) · CP \(cp) · \(ivs[0])/\(ivs[1])/\(ivs[2]) · L\(Double(levelX2) / 2)",
      "profileId": "ios-appraisal-v3",
      "profileVersion": 3,
      "formId": form.id,
      "nameEn": form.nameEn,
      "nameJa": form.nameJa,
      "cp": cp,
      "levelX2": levelX2,
      "level": Double(levelX2) / 2,
      "ivs": ["atk": ivs[0], "def": ivs[1], "sta": ivs[2]],
      "bestBuddy": false,
      "bars": [
        "atk": ["iv": ivs[0], "fill": fills[0], "confidence": 0.9, "sampledPixels": 60],
        "def": ["iv": ivs[1], "fill": fills[1], "confidence": 0.9, "sampledPixels": 60],
        "sta": ["iv": ivs[2], "fill": fills[2], "confidence": 0.9, "sampledPixels": 60],
      ],
      "confidence": ["cp": 0.95, "species": 1, "iv": 0.9, "overall": 0.9],
      "candidates": [],
      "savable": true,
      "capturedAt": now,
    ]
    enqueueResult(result)
    if UserDefaults(suiteName: appGroup)?.object(forKey: "autoIvNotify") as? Bool ?? true {
      postNotification(title: "\(form.nameEn) \(percent)% · \(ivs[0])/\(ivs[1])/\(ivs[2])", body: "CP \(cp) · L\(Double(levelX2) / 2) · read on-device")
    }
  }

  private struct PackForm: Decodable {
    let id: String
    let speciesId: String
    let nameEn: String
    let nameJa: String
    let atk: Int
    let def: Int
    let sta: Int
  }

  private struct Pack: Decodable {
    let cpm: [Double]
    let forms: [PackForm]
  }

  private func loadPack() -> Pack? {
    if let cachedPack = cachedPack { return cachedPack }
    guard let url = groupFile("auto-iv-pack.json"),
          let data = try? Data(contentsOf: url),
          let pack = try? JSONDecoder().decode(Pack.self, from: data) else { return nil }
    for form in pack.forms {
      cachedIndex[normalise(form.nameEn)] = form
      cachedIndex[normalise(form.nameJa)] = form
      cachedIndex[normalise(form.speciesId.replacingOccurrences(of: "_", with: " "))] = form
    }
    cachedPack = pack
    return pack
  }

  private func findForm(lines: [String]) -> PackForm? {
    for line in lines {
      if let form = cachedIndex[normalise(line)] { return form }
      for part in line.split(whereSeparator: { $0.isWhitespace }) {
        if let form = cachedIndex[normalise(String(part))] { return form }
      }
    }
    return nil
  }

  private func extractCp(_ lines: [String]) -> Int? {
    let text = lines.joined(separator: " ")
    let pattern = "(?:^|\\b)CP\\s*[:：]?\\s*([\\d,]{1,7})(?:\\b|$)"
    guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return nil }
    let range = NSRange(text.startIndex..<text.endIndex, in: text)
    guard let match = regex.firstMatch(in: text, options: [], range: range),
          let valueRange = Range(match.range(at: 1), in: text) else { return nil }
    return Int(text[valueRange].replacingOccurrences(of: ",", with: ""))
  }

  private func sampleFill(_ image: CGImage, y: CGFloat) -> AutoBarMeasure {
    let width = image.width
    let height = image.height
    let x0: CGFloat = 0.12
    let x1: CGFloat = 0.82
    let source = CGRect(
      x: x0 * CGFloat(width),
      y: (1.0 - y - 0.015) * CGFloat(height),
      width: (x1 - x0) * CGFloat(width),
      height: 0.03 * CGFloat(height)
    )
    guard let cropped = image.cropping(to: source) else { return AutoBarMeasure(fill: 0, iv: 0) }
    let sampleCount = AutoIvMath.samples
    let rows = 3
    var bytes = [UInt8](repeating: 0, count: sampleCount * rows * 4)
    let didDraw = bytes.withUnsafeMutableBytes { buffer -> Bool in
      guard let context = CGContext(
        data: buffer.baseAddress,
        width: sampleCount,
        height: rows,
        bitsPerComponent: 8,
        bytesPerRow: sampleCount * 4,
        space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
      ) else { return false }
      context.draw(cropped, in: CGRect(x: 0, y: 0, width: CGFloat(sampleCount), height: CGFloat(rows)))
      return true
    }
    guard didDraw else { return AutoBarMeasure(fill: 0, iv: 0) }

    var values = [Double](repeating: 0, count: sampleCount)
    for x in 0..<sampleCount {
      var peak = 0.0
      for row in 0..<rows {
        let offset = (row * sampleCount + x) * 4
        let r = Double(bytes[offset]) / 255.0
        let g = Double(bytes[offset + 1]) / 255.0
        let b = Double(bytes[offset + 2]) / 255.0
        let luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
        if luminance > peak { peak = luminance }
      }
      values[x] = peak
    }
    // Brightest row per column, then the shared edge interpolation and
    // hot-pixel guard. This matches the web and Android reads exactly.
    return AutoIvMath.measureSamples(values)
  }

  private func cpAtLevel(form: PackForm, ivs: [Int], levelX2: Int, cpm: [Double]) -> Int {
    guard levelX2 >= 2, levelX2 <= 102, cpm.count >= levelX2 - 1 else { return 0 }
    return AutoIvMath.cpAtLevel(
      cpm: cpm[levelX2 - 2],
      baseAtk: form.atk,
      baseDef: form.def,
      baseSta: form.sta,
      atkIv: ivs[0],
      defIv: ivs[1],
      staIv: ivs[2]
    )
  }

  private func normalise(_ value: String) -> String {
    value.lowercased().filter { $0.isLetter || $0.isNumber }
  }

  /**
   * A bounded cross-process queue. The extension and the host app coordinate
   * writes, so a read that lands while another appraisal is being queued cannot
   * drop either result. Keep the newest 20 reads.
   */
  private func enqueueResult(_ result: [String: Any]) {
    guard let url = groupFile("auto-iv-queue.json") else { return }
    let coordinator = NSFileCoordinator()
    var coordinationError: NSError?
    coordinator.coordinate(writingItemAt: url, options: .forMerging, error: &coordinationError) { coordinatedURL in
      var queue: [[String: Any]] = []
      if let data = try? Data(contentsOf: coordinatedURL),
         let existing = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
        queue = existing
      }
      queue.append(result)
      if queue.count > 20 {
        queue.removeFirst(queue.count - 20)
      }
      if let data = try? JSONSerialization.data(withJSONObject: queue) {
        try? data.write(to: coordinatedURL, options: .atomic)
      }
    }
    // A result written by an older extension must not be replayed after the
    // queue has been drained.
    if let stale = groupFile("auto-iv-last.json") {
      try? FileManager.default.removeItem(at: stale)
    }
  }

  private func groupFile(_ name: String) -> URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
      .appendingPathComponent(name)
  }

  private func writeStatus(active: Bool = true) {
    guard let url = groupFile("auto-iv-status.json") else { return }
    let object: [String: Any] = ["lastFrameAt": active ? Date().timeIntervalSince1970 : 0]
    if let data = try? JSONSerialization.data(withJSONObject: object) {
      try? data.write(to: url, options: .atomic)
    }
  }

  private func postNotification(title: String, body: String) {
    let center = UNUserNotificationCenter.current()
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = body
    content.sound = nil
    content.threadIdentifier = "auto-iv"
    center.add(UNNotificationRequest(identifier: "auto-iv:\(UUID().uuidString)", content: content, trigger: nil))
  }
}
