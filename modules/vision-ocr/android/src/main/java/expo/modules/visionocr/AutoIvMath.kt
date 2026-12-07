package expo.modules.visionocr

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

data class BarMeasure(val fill: Double, val iv: Int)

/**
 * The small numeric core shared by the Android auto scanner and the TypeScript
 * pipeline. Keeping it pure means the same fixtures can pin both sides without
 * an emulator or a Bitmap.
 */
object AutoIvMath {
  const val SAMPLES = 60
  const val THRESHOLD = 0.55

  /**
   * Interpolate the lit edge from 60 luminance samples. The largest lit sample
   * becomes the edge, then the luminance crossing between it and the next
   * sample recovers the fraction a rounded bar cap hides.
   */
  fun measureSamples(values: DoubleArray): BarMeasure {
    if (values.isEmpty()) return BarMeasure(0.0, 0)
    var lastLit = -1
    for (i in values.indices) {
      val value = values[i].coerceIn(0.0, 1.0)
      if (value < THRESHOLD) continue
      // A lone hot pixel at the end of the track is glare, not a full bar.
      if (i == 0 || values[i - 1].coerceIn(0.0, 1.0) >= THRESHOLD * 0.8) lastLit = i
    }
    if (lastLit < 0) return BarMeasure(0.0, 0)

    var edge = lastLit + 0.5
    if (lastLit == values.lastIndex) {
      edge = values.size.toDouble()
    } else {
      val lit = values[lastLit].coerceIn(0.0, 1.0)
      val next = values[lastLit + 1].coerceIn(0.0, 1.0)
      if (next < THRESHOLD && lit > next) {
        val t = ((lit - THRESHOLD) / (lit - next)).coerceIn(0.0, 1.0)
        edge = lastLit + 0.5 + t
      }
    }
    val fill = edge / values.size
    return BarMeasure(fill, max(0, min(15, (fill * 15).roundToInt())))
  }

  /** The same CP formula as packages/engine, kept intentionally tiny. */
  fun cpAtLevel(
    cpm: Double,
    baseAtk: Int,
    baseDef: Int,
    baseSta: Int,
    atkIv: Int,
    defIv: Int,
    staIv: Int,
  ): Int {
    val atk = (baseAtk + atkIv) * cpm
    val def = (baseDef + defIv) * cpm
    val sta = (baseSta + staIv) * cpm
    return max(10, floor(atk * sqrt(def) * sqrt(sta) / 10.0).toInt())
  }
}
