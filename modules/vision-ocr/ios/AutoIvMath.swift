import Foundation

struct AutoBarMeasure {
  let fill: Double
  let iv: Int
}

/// The same numeric core as the TypeScript sampler and the Android helper.
/// It lives in a Foundation-only file so the broadcast extension, the app
/// module and a plain `swiftc` parity check can all compile it.
enum AutoIvMath {
  static let threshold = 0.55
  static let samples = 60

  static func measureSamples(_ raw: [Double]) -> AutoBarMeasure {
    if raw.isEmpty { return AutoBarMeasure(fill: 0, iv: 0) }
    var lastLit = -1
    for index in raw.indices {
      let value = min(1, max(0, raw[index]))
      if value < threshold { continue }
      let previous: Double = index == 0 ? 1 : min(1, max(0, raw[index - 1]))
      if index == 0 || previous >= threshold * 0.8 { lastLit = index }
    }
    if lastLit < 0 { return AutoBarMeasure(fill: 0, iv: 0) }

    var edge = Double(lastLit) + 0.5
    if lastLit == raw.count - 1 {
      edge = Double(raw.count)
    } else {
      let lit = min(1, max(0, raw[lastLit]))
      let next = min(1, max(0, raw[lastLit + 1]))
      if next < threshold && lit > next {
        let t = min(1, max(0, (lit - threshold) / (lit - next)))
        edge = Double(lastLit) + 0.5 + t
      }
    }
    let fill = edge / Double(raw.count)
    return AutoBarMeasure(fill: fill, iv: max(0, min(15, Int((fill * 15).rounded()))))
  }

  static func cpAtLevel(
    cpm: Double,
    baseAtk: Int,
    baseDef: Int,
    baseSta: Int,
    atkIv: Int,
    defIv: Int,
    staIv: Int
  ) -> Int {
    let atk = Double(baseAtk + atkIv) * cpm
    let def = Double(baseDef + defIv) * cpm
    let sta = Double(baseSta + staIv) * cpm
    return max(10, Int(floor(atk * sqrt(def) * sqrt(sta) / 10.0)))
  }
}
