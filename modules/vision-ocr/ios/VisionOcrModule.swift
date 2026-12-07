import ExpoModulesCore
import ReplayKit
import Vision
import UIKit

public class VisionOcrModule: Module {
  private static let appGroup = "group.com.trainercompanion.app"

  public func definition() -> ModuleDefinition {
    Name("VisionOcr")

    AsyncFunction("recognizeScreenshot") { (base64: String, width: Double, height: Double, profileId: String?, language: String?, captureCrop: Bool?) -> [String: Any] in
      guard let image = decodeImage(base64) else {
        throw VisionOcrError("The screenshot could not be decoded.")
      }
      let tokens = try recognizeText(in: image, language: language == "ja" ? "ja" : "en")
      let samples = sampleBars(in: image, profileId: profileId)
      return [
        "tokens": tokens,
        "barSamples": samples,
        "image": ["width": Double(image.size.width), "height": Double(image.size.height)],
        "profileId": profileId ?? "ios-appraisal-v3",
        "headerCrop": (captureCrop == true ? headerCropBase64(image) : nil) as Any,
      ]
    }

    AsyncFunction("autoIvStatus") { () -> [String: Any] in
      installPack()
      return autoStatus()
    }

    AsyncFunction("startAutoIv") { () -> [String: Any] in
      // Refresh the App Group copy on each launch so an app update cannot keep
      // the extension on an old species/CPM pack.
      installPack(force: true)
      presentBroadcastPicker()
      return autoStatus(
        reason: "Tap the broadcast button, then switch to Pokémon GO. Results arrive as a notification banner."
      )
    }

    AsyncFunction("stopAutoIv") { () -> [String: Any] in
      // iOS owns the broadcast session; the user stops it from the red status
      // indicator. We do not pretend to terminate another process.
      autoStatus(reason: "Stop the screen broadcast from the iOS status indicator.")
    }

    AsyncFunction("captureAutoIv") { () -> [String: Any] in
      autoStatus(reason: "The iOS broadcast reads changed frames automatically; there is no per-frame button.")
    }

    AsyncFunction("consumeAutoIvResult") { () -> String? in
      guard let url = groupFile("auto-iv-queue.json") else { return nil }
      var raw: String?
      let coordinator = NSFileCoordinator()
      var coordinationError: NSError?
      coordinator.coordinate(writingItemAt: url, options: .forMerging, error: &coordinationError) { coordinatedURL in
        guard let data = try? Data(contentsOf: coordinatedURL),
              let object = try? JSONSerialization.jsonObject(with: data),
              var queue = object as? [[String: Any]] else { return }
        guard let first = queue.first else { return }
        queue.removeFirst()
        if let encoded = try? JSONSerialization.data(withJSONObject: first) {
          raw = String(data: encoded, encoding: .utf8)
        }
        if let remaining = try? JSONSerialization.data(withJSONObject: queue) {
          try? remaining.write(to: coordinatedURL, options: .atomic)
        }
      }
      if raw != nil { return raw }
      // Migration fallback for a result written before the queue existed.
      guard let legacy = groupFile("auto-iv-last.json"),
            let legacyRaw = try? String(contentsOf: legacy, encoding: .utf8) else { return nil }
      try? FileManager.default.removeItem(at: legacy)
      return legacyRaw
    }

    AsyncFunction("setAutoIvNotifications") { (enabled: Bool) in
      UserDefaults(suiteName: Self.appGroup)?.set(enabled, forKey: "autoIvNotify")
    }
  }

  private func groupFile(_ name: String) -> URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: Self.appGroup)?
      .appendingPathComponent(name)
  }

  private func installPack(force: Bool = false) {
    guard let destination = groupFile("auto-iv-pack.json") else { return }
    if !force, FileManager.default.fileExists(atPath: destination.path) { return }
    // CocoaPods may copy resources into the host app rather than the module
    // bundle, so check both before declaring Auto IV unsupported.
    let source = [Bundle(for: VisionOcrModule.self), Bundle.main]
      .compactMap { $0.url(forResource: "auto-iv-pack", withExtension: "json") }
      .first
    guard let source = source, let data = try? Data(contentsOf: source) else { return }
    // Atomic write replaces the previous pack without leaving a half-written
    // file if the app is suspended during the copy.
    try? data.write(to: destination, options: .atomic)
  }

  private func autoStatus(reason: String? = nil) -> [String: Any] {
    var listening = false
    if let url = groupFile("auto-iv-status.json"),
       let data = try? Data(contentsOf: url),
       let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
       let at = object["lastFrameAt"] as? Double {
      listening = Date().timeIntervalSince1970 - at < 15
    }
    return [
      "supported": groupFile("auto-iv-pack.json") != nil,
      "listening": listening,
      "platform": "ios",
      "needsPermission": !listening,
      "reason": reason ?? (listening ? NSNull() : "Start the screen broadcast from Control Center."),
    ]
  }

  private func presentBroadcastPicker() {
    guard let controller = topViewController() else { return }
    let picker = RPSystemBroadcastPickerView(frame: CGRect(x: 0, y: 0, width: 72, height: 72))
    picker.preferredExtension = "\(Bundle.main.bundleIdentifier ?? "com.trainercompanion.app").AutoIvBroadcast"
    picker.showsMicrophoneButton = false
    let sheet = UIViewController()
    sheet.view.backgroundColor = .systemBackground
    sheet.view.addSubview(picker)
    picker.translatesAutoresizingMaskIntoConstraints = false
    NSLayoutConstraint.activate([
      picker.centerXAnchor.constraint(equalTo: sheet.view.centerXAnchor),
      picker.centerYAnchor.constraint(equalTo: sheet.view.centerYAnchor),
      picker.widthAnchor.constraint(equalToConstant: 72),
      picker.heightAnchor.constraint(equalToConstant: 72),
    ])
    sheet.modalPresentationStyle = .pageSheet
    controller.present(sheet, animated: true)
  }

  private func topViewController() -> UIViewController? {
    let scene = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .first
    var current = scene?.windows.first(where: { $0.isKeyWindow })?.rootViewController
    while let presented = current?.presentedViewController { current = presented }
    return current
  }

  /// Header-only JPEG, bounded to 720 px wide, for the opt-in failure queue.
  private func headerCropBase64(_ image: UIImage) -> String? {
    guard let cgImage = image.cgImage else { return nil }
    let top = 0.06 * CGFloat(cgImage.height)
    let height = 0.32 * CGFloat(cgImage.height)
    let source = CGRect(x: 0, y: top, width: CGFloat(cgImage.width), height: height)
    guard let cropped = cgImage.cropping(to: source) else { return nil }
    let uiImage = UIImage(cgImage: cropped)
    let scale = min(1, 720 / max(1, uiImage.size.width))
    let target = CGSize(width: uiImage.size.width * scale, height: uiImage.size.height * scale)
    let resized = UIGraphicsImageRenderer(size: target).image { _ in
      uiImage.draw(in: CGRect(origin: .zero, size: target))
    }
    guard let data = resized.jpegData(compressionQuality: 0.72) else { return nil }
    return "data:image/jpeg;base64," + data.base64EncodedString()
  }

  private func decodeImage(_ base64: String) -> UIImage? {
    let clean = base64.replacingOccurrences(of: "data:image/", with: "")
      .split(separator: ",").last.map(String.init) ?? base64
    guard let data = Data(base64Encoded: clean, options: .ignoreUnknownCharacters) else { return nil }
    return UIImage(data: data)
  }

  private func recognizeText(in image: UIImage, language: String) throws -> [[String: Any]] {
    guard let cgImage = image.cgImage else { throw VisionOcrError("No CGImage in screenshot.") }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = language == "ja" ? ["ja-JP", "en-US"] : ["en-US", "ja-JP"]
    // Species, CP and Appraise live in the top third. Vision coordinates are
    // bottom-left based, so this is the complement of the same header crop used
    // by Android and the browser. Bars are still sampled from the full image.
    request.regionOfInterest = CGRect(x: 0, y: 0.62, width: 1, height: 0.32)
    let handler = VNImageRequestHandler(cgImage: cgImage, orientation: .up, options: [:])
    try handler.perform([request])

    var out: [[String: Any]] = []
    for observation in request.results ?? [] {
      guard let top = observation.topCandidates(1).first else { continue }
      let box = observation.boundingBox
      out.append([
        "text": top.string,
        "confidence": Double(top.confidence),
        "box": [
          "x": Double(box.origin.x),
          "y": Double(1.0 - box.origin.y - box.size.height),
          "w": Double(box.size.width),
          "h": Double(box.size.height),
        ],
      ])
    }
    return out
  }

  /// The profile coordinates are normalised. The native side only samples; the
  /// JS scanner decides whether a fill is 7 or 8 and whether the read is safe.
  private func sampleBars(in image: UIImage, profileId: String?) -> [String: Any] {
    let isAndroid = profileId?.contains("android") ?? false
    let ys: [CGFloat] = isAndroid ? [0.58, 0.65, 0.72] : [0.62, 0.68, 0.74]
    let x0: CGFloat = isAndroid ? 0.10 : 0.12
    let x1: CGFloat = isAndroid ? 0.82 : 0.82
    return [
      "atk": sampleRow(image, y: ys[0], x0: x0, x1: x1) as Any,
      "def": sampleRow(image, y: ys[1], x0: x0, x1: x1) as Any,
      "sta": sampleRow(image, y: ys[2], x0: x0, x1: x1) as Any,
    ]
  }

  private func sampleRow(_ image: UIImage, y: CGFloat, x0: CGFloat, x1: CGFloat) -> [Double]? {
    let pixelWidth = 120
    let pixelHeight = 3
    guard let cgImage = image.cgImage else { return nil }
    var pixels = [UInt8](repeating: 0, count: pixelWidth * pixelHeight * 4)
    let colorSpace = CGColorSpaceCreateDeviceRGB()

    // Draw only the bar's horizontal strip, scaled to a stable 120 px width.
    let source = CGRect(
      x: x0 * CGFloat(cgImage.width),
      y: (1.0 - y - 0.015) * CGFloat(cgImage.height),
      width: (x1 - x0) * CGFloat(cgImage.width),
      height: 0.03 * CGFloat(cgImage.height)
    )
    guard let cropped = cgImage.cropping(to: source) else { return nil }
    let didDraw = pixels.withUnsafeMutableBytes { buffer -> Bool in
      guard let context = CGContext(
        data: buffer.baseAddress,
        width: pixelWidth,
        height: pixelHeight,
        bitsPerComponent: 8,
        bytesPerRow: pixelWidth * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
      ) else { return false }
      context.draw(cropped, in: CGRect(x: 0, y: 0, width: CGFloat(pixelWidth), height: CGFloat(pixelHeight)))
      return true
    }
    guard didDraw else { return nil }

    var row = [Double](repeating: 0, count: pixelWidth)
    for x in 0..<pixelWidth {
      // A short bar only covers part of this strip. Keep its brightest row so
      // the track below it does not dilute the fill signal.
      var peak = 0.0
      for yy in 0..<pixelHeight {
        let index = (yy * pixelWidth + x) * 4
        let r = Double(pixels[index]) / 255.0
        let g = Double(pixels[index + 1]) / 255.0
        let b = Double(pixels[index + 2]) / 255.0
        let luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
        if luminance > peak { peak = luminance }
      }
      row[x] = peak
    }
    return row
  }
}

struct VisionOcrError: Error, LocalizedError {
  let message: String
  init(_ message: String) { self.message = message }
  var errorDescription: String? { message }
}
