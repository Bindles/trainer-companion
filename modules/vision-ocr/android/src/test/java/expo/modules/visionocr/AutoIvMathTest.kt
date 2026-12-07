package expo.modules.visionocr

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class AutoIvMathTest {
  private fun fixture(): JSONObject {
    val stream = javaClass.classLoader?.getResourceAsStream("ocr-parity.json")
      ?: error("ocr-parity.json is missing from the unit-test resources")
    return JSONObject(stream.bufferedReader().use { it.readText() })
  }

  @Test
  fun barSamplingMatchesTheSharedFixtures() {
    val bars = fixture().getJSONArray("bars")
    for (index in 0 until bars.length()) {
      val item = bars.getJSONObject(index)
      val raw = item.getJSONArray("samples")
      val samples = DoubleArray(raw.length()) { raw.getDouble(it) }
      val measured = AutoIvMath.measureSamples(samples)
      assertEquals(item.getString("name"), item.getDouble("fill"), measured.fill, 1e-12)
      assertEquals(item.getString("name"), item.getInt("iv"), measured.iv)
    }
  }

  @Test
  fun cpFormulaMatchesTheSharedFixtures() {
    val cases = fixture().getJSONArray("cp")
    for (index in 0 until cases.length()) {
      val item = cases.getJSONObject(index)
      val cp = AutoIvMath.cpAtLevel(
        item.getDouble("cpm"),
        item.getInt("baseAtk"),
        item.getInt("baseDef"),
        item.getInt("baseSta"),
        item.getInt("atkIv"),
        item.getInt("defIv"),
        item.getInt("staIv"),
      )
      assertEquals(item.getString("name"), item.getInt("cp"), cp)
    }
  }
}
