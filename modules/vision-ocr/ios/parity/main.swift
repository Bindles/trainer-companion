import Foundation

// Compiled with AutoIvMath.swift by the native CI job:
//   swiftc modules/vision-ocr/ios/AutoIvMath.swift modules/vision-ocr/ios/parity/main.swift
//   ./ocr-parity modules/vision-ocr/test/ocr-parity.json

let path = CommandLine.arguments.count > 1
  ? CommandLine.arguments[1]
  : "modules/vision-ocr/test/ocr-parity.json"
let url = URL(fileURLWithPath: path)
let data = try Data(contentsOf: url)
guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
  fatalError("ocr-parity.json is not an object")
}

var failures = 0
if let bars = root["bars"] as? [[String: Any]] {
  for item in bars {
    let name = item["name"] as? String ?? "bar"
    let samples = (item["samples"] as? [NSNumber])?.map(\.doubleValue) ?? []
    let expectedFill = (item["fill"] as? NSNumber)?.doubleValue ?? -1
    let expectedIv = (item["iv"] as? NSNumber)?.intValue ?? -1
    let measured = AutoIvMath.measureSamples(samples)
    if abs(measured.fill - expectedFill) > 1e-12 || measured.iv != expectedIv {
      print("FAIL bar \(name): got \(measured.fill)/\(measured.iv), expected \(expectedFill)/\(expectedIv)")
      failures += 1
    }
  }
}

if let cases = root["cp"] as? [[String: Any]] {
  for item in cases {
    let name = item["name"] as? String ?? "cp"
    let cp = AutoIvMath.cpAtLevel(
      cpm: (item["cpm"] as? NSNumber)?.doubleValue ?? 0,
      baseAtk: (item["baseAtk"] as? NSNumber)?.intValue ?? 0,
      baseDef: (item["baseDef"] as? NSNumber)?.intValue ?? 0,
      baseSta: (item["baseSta"] as? NSNumber)?.intValue ?? 0,
      atkIv: (item["atkIv"] as? NSNumber)?.intValue ?? 0,
      defIv: (item["defIv"] as? NSNumber)?.intValue ?? 0,
      staIv: (item["staIv"] as? NSNumber)?.intValue ?? 0
    )
    let expected = (item["cp"] as? NSNumber)?.intValue ?? -1
    if cp != expected {
      print("FAIL cp \(name): got \(cp), expected \(expected)")
      failures += 1
    }
  }
}

if failures > 0 {
  print("\(failures) parity failure(s)")
  exit(1)
}
print("Swift OCR math matches the shared fixtures.")
