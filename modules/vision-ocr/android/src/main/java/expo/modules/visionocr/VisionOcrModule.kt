package expo.modules.visionocr

import android.app.Activity
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.util.Base64
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.japanese.JapaneseTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.events.OnActivityResultPayload
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import java.io.ByteArrayOutputStream
import kotlin.math.max

class VisionOcrModule : Module() {
  private var startPromise: Promise? = null
  private var latinRecognizer: TextRecognizer? = null
  private var japaneseRecognizer: TextRecognizer? = null

  override fun definition() = ModuleDefinition {
    Name("VisionOcr")

    AsyncFunction("recognizeScreenshot") { base64: String, width: Double, height: Double, profileId: String?, language: String?, captureCrop: Boolean?, promise: Promise ->
      val clean = base64.substringAfter(',', base64)
      val bytes = try {
        Base64.decode(clean, Base64.DEFAULT)
      } catch (error: Exception) {
        promise.reject("ERR_DECODE", "The screenshot could not be decoded.", error)
        return@AsyncFunction
      }
      val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
      if (bitmap == null) {
        promise.reject("ERR_DECODE", "The screenshot could not be decoded.", null)
        return@AsyncFunction
      }

      val samples = sampleBars(bitmap, profileId)
      val fullWidth = bitmap.width
      val fullHeight = bitmap.height
      val headerTop = (fullHeight * 0.06).toInt().coerceIn(0, fullHeight - 1)
      val headerHeight = ((0.38 - 0.06) * fullHeight).toInt()
        .coerceIn(1, fullHeight - headerTop)
      val header = Bitmap.createBitmap(bitmap, 0, headerTop, fullWidth, headerHeight)
      val image = InputImage.fromBitmap(header, 0)
      val recognizer = if (language == "ja") {
        japaneseRecognizer ?: TextRecognition
          .getClient(JapaneseTextRecognizerOptions.Builder().build())
          .also { japaneseRecognizer = it }
      } else {
        latinRecognizer ?: TextRecognition
          .getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
          .also { latinRecognizer = it }
      }
      recognizer.process(image)
        .addOnSuccessListener { text ->
          val crop = if (captureCrop == true) {
            val scale = (720.0 / header.width).coerceAtMost(1.0)
            val scaled = if (scale < 1.0) {
              Bitmap.createScaledBitmap(
                header,
                (header.width * scale).toInt().coerceAtLeast(1),
                (header.height * scale).toInt().coerceAtLeast(1),
                true
              )
            } else {
              header
            }
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 72, out)
            if (scaled !== header) scaled.recycle()
            "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
          } else {
            null
          }
          header.recycle()
          bitmap.recycle()
          val tokens = mutableListOf<Map<String, Any>>()
          for (block in text.textBlocks) {
            for (line in block.lines) {
              val box = line.boundingBox ?: continue
              tokens.add(
                mapOf(
                  "text" to line.text,
                  "confidence" to 0.9,
                  "box" to mapOf(
                    "x" to box.left.toDouble() / fullWidth,
                    "y" to (headerTop + box.top).toDouble() / fullHeight,
                    "w" to box.width().toDouble() / fullWidth,
                    "h" to box.height().toDouble() / fullHeight
                  )
                )
              )
            }
          }
          promise.resolve(
            mapOf(
              "tokens" to tokens,
              "barSamples" to samples,
              "image" to mapOf("width" to width, "height" to height),
              "profileId" to (profileId ?: "android-appraisal-v3"),
              "headerCrop" to crop
            )
          )
        }
        .addOnFailureListener { error ->
          header.recycle()
          bitmap.recycle()
          promise.reject("ERR_OCR", "Text recognition failed.", error)
        }
    }

    AsyncFunction("autoIvStatus") {
      autoStatus(
        supported = packAvailable(),
        listening = AutoIvService.running,
        reason = when {
          !packAvailable() -> "The Auto IV asset pack is missing from this build. Rebuild after npm run build:auto-pack."
          AutoIvService.running -> null
          else -> "Start Auto IV to grant screen capture for this session."
        }
      )
    }

    AsyncFunction("startAutoIv") { promise: Promise ->
      if (!packAvailable()) {
        promise.resolve(autoStatus(false, false, "The Auto IV asset pack is missing from this build."))
        return@AsyncFunction
      }
      if (AutoIvService.running) {
        promise.resolve(autoStatus(true, true, null))
        return@AsyncFunction
      }
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(autoStatus(false, false, "Open the app before starting Auto IV."))
        return@AsyncFunction
      }
      startPromise = promise
      val manager = activity.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      activity.startActivityForResult(manager.createScreenCaptureIntent(), REQUEST_CAPTURE)
    }

    AsyncFunction("stopAutoIv") {
      val context = appContext.reactContext
      if (context != null) {
        context.stopService(Intent(context, AutoIvService::class.java))
      }
      autoStatus(true, false, null)
    }

    AsyncFunction("captureAutoIv") {
      val context = appContext.reactContext
      if (context == null || !AutoIvService.running) {
        return@AsyncFunction autoStatus(packAvailable(), false, "Start Auto IV first; once it is watching, this reads the next frame immediately.")
      }
      context.startService(
        Intent(context, AutoIvService::class.java).setAction(AutoIvService.ACTION_CAPTURE)
      )
      autoStatus(true, true, null)
    }

    AsyncFunction("consumeAutoIvResult") {
      val context = appContext.reactContext ?: return@AsyncFunction null
      val prefs = context.getSharedPreferences(AutoIvService.PREFS, Context.MODE_PRIVATE)
      synchronized(AutoIvService.resultLock) {
        val queue = try {
          JSONArray(prefs.getString(AutoIvService.KEY_RESULT_QUEUE, "[]") ?: "[]")
        } catch (_: Exception) {
          JSONArray()
        }
        val raw = when {
          queue.length() > 0 -> queue.getString(0).also {
            queue.remove(0)
            prefs.edit().putString(AutoIvService.KEY_RESULT_QUEUE, queue.toString()).apply()
          }
          // Migration fallback for a result written by an older service build.
          else -> prefs.getString(AutoIvService.KEY_LAST_RESULT, null)?.also {
            prefs.edit().remove(AutoIvService.KEY_LAST_RESULT).apply()
          }
        }
        if (queue.length() == 0) {
          context.getSystemService(NotificationManager::class.java)?.cancel(AutoIvService.RESULT_ID)
        }
        raw
      }
    }

    AsyncFunction("setAutoIvNotifications") { enabled: Boolean ->
      val context = appContext.reactContext ?: return@AsyncFunction
      context.getSharedPreferences(AutoIvService.PREFS, Context.MODE_PRIVATE)
        .edit()
        .putBoolean(AutoIvService.KEY_NOTIFY, enabled)
        .apply()
    }

    OnDestroy {
      latinRecognizer?.close()
      latinRecognizer = null
      japaneseRecognizer?.close()
      japaneseRecognizer = null
    }

    OnActivityResult { _, payload: OnActivityResultPayload ->
      if (payload.requestCode != REQUEST_CAPTURE) return@OnActivityResult
      val promise = startPromise ?: return@OnActivityResult
      startPromise = null
      val data = payload.data
      if (payload.resultCode != Activity.RESULT_OK || data == null) {
        promise.resolve(autoStatus(true, false, "Screen capture was not granted."))
        return@OnActivityResult
      }
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(autoStatus(false, false, "The app context is unavailable."))
        return@OnActivityResult
      }
      val intent = Intent(context, AutoIvService::class.java).apply {
        action = AutoIvService.ACTION_START
        putExtra(AutoIvService.EXTRA_RESULT_CODE, payload.resultCode)
        putExtra(AutoIvService.EXTRA_RESULT_DATA, data)
      }
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
      promise.resolve(autoStatus(true, true, null))
    }
  }

  private fun packAvailable(): Boolean = appContext.reactContext?.let { AutoIvPack.load(it) } != null

  private fun autoStatus(supported: Boolean, listening: Boolean, reason: String?): Map<String, Any?> = mapOf(
    "supported" to supported,
    "listening" to listening,
    "platform" to "android",
    "needsPermission" to !listening,
    "reason" to reason
  )

  companion object {
    private const val REQUEST_CAPTURE = 0x4A11
  }

  private fun sampleBars(bitmap: Bitmap, profileId: String?): Map<String, Any?> {
    val isIOS = profileId != null && profileId.contains("ios")
    val ys = if (isIOS) doubleArrayOf(0.62, 0.68, 0.74) else doubleArrayOf(0.58, 0.65, 0.72)
    val x0 = if (isIOS) 0.12 else 0.10
    val x1 = 0.82
    return mapOf(
      "atk" to sampleRow(bitmap, ys[0], x0, x1),
      "def" to sampleRow(bitmap, ys[1], x0, x1),
      "sta" to sampleRow(bitmap, ys[2], x0, x1)
    )
  }

  private fun sampleRow(bitmap: Bitmap, y: Double, x0: Double, x1: Double): DoubleArray? {
    val left = (x0 * bitmap.width).toInt().coerceIn(0, bitmap.width - 1)
    val right = (x1 * bitmap.width).toInt().coerceIn(left + 1, bitmap.width)
    val centerY = (y * bitmap.height).toInt().coerceIn(0, bitmap.height - 1)
    val width = 120
    // The bar can sit a few pixels below its nominal y on another screen size.
    // Keep the brightest sampled row per column instead of averaging the strip
    // into the dark track.
    val rows = max(3, (bitmap.height * 0.012).toInt())
    val out = DoubleArray(width)
    for (i in 0 until width) {
      val x = left + ((right - left) * i / max(1, width - 1))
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
      out[i] = peak
    }
    return out
  }
}
