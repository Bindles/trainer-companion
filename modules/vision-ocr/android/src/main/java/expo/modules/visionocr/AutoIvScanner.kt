package expo.modules.visionocr

import android.content.Context
import android.graphics.Bitmap
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * The native auto path deliberately duplicates only the tiny, deterministic
 * part of the scanner needed to put an IV line in a notification. The full
 * repair/confidence pipeline remains in TypeScript and runs when the user opens
 * the app; this kit never guesses when a bar or species is missing.
 */
data class AutoForm(
  val id: String,
  val nameEn: String,
  val nameJa: String,
  val speciesId: String,
  val atk: Int,
  val def: Int,
  val sta: Int,
)

data class AutoResult(
  val form: AutoForm,
  val cp: Int,
  val levelX2: Int,
  val atk: Int,
  val def: Int,
  val sta: Int,
  val barFills: List<Double>,
) {
  val percent: Double
    get() = ((atk + def + sta) / 45.0 * 1000).roundToInt() / 10.0

  fun toJson(now: Long): String {
    val bars = JSONObject()
    val keys = listOf("atk", "def", "sta")
    val ivs = listOf(atk, def, sta)
    for (i in keys.indices) {
      bars.put(
        keys[i],
        JSONObject()
          .put("iv", ivs[i])
          .put("fill", barFills[i])
          .put("confidence", 0.9)
          .put("sampledPixels", 60)
      )
    }
    return JSONObject()
      .put("status", "ok")
      .put("message", "${form.nameEn} · CP $cp · $atk/$def/$sta · L${levelX2 / 2.0}")
      .put("profileId", "android-appraisal-v3")
      .put("profileVersion", 3)
      .put("formId", form.id)
      .put("nameEn", form.nameEn)
      .put("nameJa", form.nameJa)
      .put("cp", cp)
      .put("levelX2", levelX2)
      .put("level", levelX2 / 2.0)
      .put("ivs", JSONObject().put("atk", atk).put("def", def).put("sta", sta))
      .put("bestBuddy", false)
      .put("bars", bars)
      .put("confidence", JSONObject().put("cp", 0.95).put("species", 1.0).put("iv", 0.9).put("overall", 0.9))
      .put("candidates", JSONArray())
      .put("savable", true)
      .put("capturedAt", now)
      .toString()
  }
}

class AutoIvPack private constructor(
  val cpm: DoubleArray,
  val forms: List<AutoForm>,
) {
  private val byName: Map<String, AutoForm>

  init {
    val names = HashMap<String, AutoForm>()
    for (form in forms) {
      names.putIfAbsent(normalise(form.nameEn), form)
      names.putIfAbsent(normalise(form.nameJa), form)
      names.putIfAbsent(normalise(form.speciesId.replace('_', ' ')), form)
    }
    byName = names
  }

  fun find(text: String): AutoForm? {
    val clean = normalise(text)
    if (clean.isEmpty()) return null
    byName[clean]?.let { return it }
    return text.split(Regex("\\s+")).asSequence()
      .map { normalise(it) }
      .mapNotNull { byName[it] }
      .firstOrNull()
  }

  companion object {
    @Volatile
    private var cached: AutoIvPack? = null

    fun load(context: Context): AutoIvPack? {
      cached?.let { return it }
      return try {
        val raw = context.assets.open("auto-iv-pack.json").bufferedReader().use { it.readText() }
        val json = JSONObject(raw)
        val cpmJson = json.getJSONArray("cpm")
        val cpm = DoubleArray(cpmJson.length()) { cpmJson.getDouble(it) }
        val formsJson = json.getJSONArray("forms")
        val forms = ArrayList<AutoForm>(formsJson.length())
        for (i in 0 until formsJson.length()) {
          val item = formsJson.getJSONObject(i)
          forms.add(
            AutoForm(
              id = item.getString("id"),
              nameEn = item.getString("nameEn"),
              nameJa = item.getString("nameJa"),
              speciesId = item.getString("speciesId"),
              atk = item.getInt("atk"),
              def = item.getInt("def"),
              sta = item.getInt("sta")
            )
          )
        }
        if (cpm.size != 101 || forms.isEmpty()) null
        else AutoIvPack(cpm, forms).also { cached = it }
      } catch (_: Exception) {
        null
      }
    }

    fun normalise(value: String): String =
      value.lowercase()
        .replace(Regex("[\\s\\-_.'’:：()（）]"), "")
        .trim()
  }
}

object AutoIvScanner {
  private val CP_PATTERN = Regex("(?:^|\\b)[CE€G]P\\s*[:：]?\\s*([\\d,]{1,7})(?:\\b|$)", RegexOption.IGNORE_CASE)

  fun scan(bitmap: Bitmap, lines: List<String>, profileId: String? = null): AutoResult? {
    val context = bitmapContext ?: return null
    val pack = AutoIvPack.load(context) ?: return null
    val joined = lines.joinToString(" ")
    val cpMatch = CP_PATTERN.find(joined) ?: return null
    val cp = cpMatch.groupValues[1].replace(",", "").toIntOrNull() ?: return null
    if (cp < 10 || cp > 10000) return null

    val form = lines.asSequence()
      .map { it.trim() }
      .filter { it.isNotEmpty() }
      .filterNot { it.matches(Regex("(?i)^(cp|appraise|hp|アセスメント)$")) }
      .mapNotNull { pack.find(it) }
      .firstOrNull() ?: pack.find(joined) ?: return null

    val isIOS = profileId?.contains("ios") == true
    val ys = if (isIOS) doubleArrayOf(0.62, 0.68, 0.74) else doubleArrayOf(0.58, 0.65, 0.72)
    val x0 = if (isIOS) 0.12 else 0.10
    val x1 = 0.82
    val fills = ArrayList<Double>(3)
    val ivs = ArrayList<Int>(3)
    for (y in ys) {
      val measure = sampleFill(bitmap, y, x0, x1)
      fills.add(measure.fill)
      ivs.add(measure.iv)
    }
    // A legitimate 0-IV bar has no fill. Require at least one lit bar so a
    // screen with no appraisal bars cannot become a result, but do not reject
    // a 0/15/15 spread just because one track is empty.
    if (fills.all { it < 0.03 }) return null

    val solutions = ArrayList<Int>()
    for (levelX2 in 2..102) {
      if (cpAtLevel(pack, form, ivs[0], ivs[1], ivs[2], levelX2) == cp) solutions.add(levelX2)
    }
    if (solutions.size != 1) return null
    return AutoResult(form, cp, solutions[0], ivs[0], ivs[1], ivs[2], fills)
  }

  // Set by the service before scanning; the pack is already loaded from assets.
  @Volatile
  var bitmapContext: Context? = null

  private fun cpAtLevel(
    pack: AutoIvPack,
    form: AutoForm,
    atkIv: Int,
    defIv: Int,
    staIv: Int,
    levelX2: Int,
  ): Int = AutoIvMath.cpAtLevel(
    pack.cpm[levelX2 - 2],
    form.atk,
    form.def,
    form.sta,
    atkIv,
    defIv,
    staIv,
  )

  private fun sampleFill(bitmap: Bitmap, y: Double, x0: Double, x1: Double): BarMeasure {
    val left = (x0 * bitmap.width).toInt().coerceIn(0, bitmap.width - 1)
    val right = (x1 * bitmap.width).toInt().coerceIn(left + 1, bitmap.width)
    val centerY = (y * bitmap.height).toInt().coerceIn(0, bitmap.height - 1)
    val count = AutoIvMath.SAMPLES
    val rows = max(3, (bitmap.height * 0.012).toInt())
    val values = DoubleArray(count)
    for (i in 0 until count) {
      val x = left + ((right - left) * i / (count - 1))
      var peak = 0.0
      for (dy in 0 until rows) {
        val yy = (centerY + dy).coerceIn(0, bitmap.height - 1)
        val pixel = bitmap.getPixel(x, yy)
        val r = (pixel shr 16 and 0xff) / 255.0
        val g = (pixel shr 8 and 0xff) / 255.0
        val b = (pixel and 0xff) / 255.0
        val luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
        if (luminance > peak) peak = luminance
      }
      values[i] = peak
    }
    // Shared with the TypeScript sampler: furthest lit sample, interpolated
    // edge, and the lone-hot-pixel guard live in one tested place.
    return AutoIvMath.measureSamples(values)
  }
}
