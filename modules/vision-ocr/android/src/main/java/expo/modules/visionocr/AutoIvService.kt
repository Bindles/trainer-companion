package expo.modules.visionocr

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.WindowManager
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.japanese.JapaneseTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max

/**
 * Continuous, on-device screen reading. A single MediaProjection session keeps
 * sampling frames while the user plays; frames are diffed and OCR'd at roughly
 * one frame per second, and only a complete, uniquely solved appraisal is
 * queued. Nothing is recorded, stored as an image or uploaded.
 */
class AutoIvService : Service() {
  private var projection: MediaProjection? = null
  private var projectionCallback: MediaProjection.Callback? = null
  private var thread: HandlerThread? = null
  private var handler: Handler? = null
  private val worker = Executors.newSingleThreadExecutor()
  private val loopActive = AtomicBoolean(false)
  private val forceNextScan = AtomicBoolean(false)
  @Volatile private var recognizer: TextRecognizer? = null
  @Volatile private var japaneseRecognizer: TextRecognizer? = null

  private var reader: ImageReader? = null
  private var virtualDisplay: VirtualDisplay? = null
  private var captureWidth = 0
  private var captureHeight = 0
  private var captureDensity = 0

  private var lastFrameKey = 0L
  private var lastScanAt = 0L
  private var lastControlText = ""
  private var lastMissAt = 0L
  private var lastResultKey = ""
  private var lastResultAt = 0L

  override fun onCreate() {
    super.onCreate()
    running = true
    createChannels()
    thread = HandlerThread("auto-iv-capture").also { it.start() }
    handler = Handler(thread!!.looper)
    AutoIvScanner.bitmapContext = applicationContext
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) {
      // A sticky restart cannot restore a MediaProjection token; do not sit in
      // the foreground without a capture session.
      stopSelf()
      return START_NOT_STICKY
    }
    when (intent.action) {
      ACTION_STOP -> {
        stopSelf()
        return START_NOT_STICKY
      }
      ACTION_START -> {
        startForegroundCompat(controlNotification("Watching automatically. Open the appraisal in Pokémon GO.", false))
        val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
        @Suppress("DEPRECATION")
        val data = intent.getParcelableExtra(EXTRA_RESULT_DATA) as? Intent
        if (resultCode != 0 && data != null) {
          attachProjection(resultCode, data)
        } else {
          stopSelf()
        }
      }
      ACTION_CAPTURE -> {
        startForegroundCompat(controlNotification("Reading the next frame on-device…", false))
        if (projection == null) {
          updateControl("Screen permission expired. Open Trainer Companion and start Auto IV again.", false)
        } else {
          forceNextScan.set(true)
          // The loop may have been waiting on a still frame; a manual request
          // must still process the next available frame.
          startLoop()
        }
      }
      else -> {
        stopSelf()
        return START_NOT_STICKY
      }
    }
    return START_NOT_STICKY
  }

  private fun attachProjection(resultCode: Int, data: Intent) {
    try {
      val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      val next = manager.getMediaProjection(resultCode, data) ?: return
      projection?.stop()
      projection = next
      projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
          projection = null
          stopSelf()
        }
      }
      next.registerCallback(projectionCallback!!, handler)
      startLoop()
    } catch (_: Exception) {
      stopSelf()
    }
  }

  /**
   * One worker owns the projection, ImageReader and OCR client for the whole
   * session. Polling `acquireLatestImage` (instead of creating a virtual
   * display per read) keeps the game smooth and removes the old notification-
   * shade timing hack.
   */
  private fun startLoop() {
    if (!loopActive.compareAndSet(false, true)) return
    worker.execute {
      try {
        while (loopActive.get()) {
          val current = projection
          if (current == null) break
          try {
            if (!ensureSession(current)) {
              Thread.sleep(800)
              continue
            }
            Thread.sleep(FRAME_INTERVAL_MS)
            val bitmap = grabLatestFrame() ?: continue
            try {
              val now = SystemClock.elapsedRealtime()
              val forced = forceNextScan.getAndSet(false)
              if (!forced && now - lastScanAt < SCAN_INTERVAL_MS) continue
              val key = frameKey(bitmap)
              if (!forced && key == lastFrameKey) continue
              lastFrameKey = key
              lastScanAt = now
              processFrame(current, bitmap, now)
            } finally {
              bitmap.recycle()
            }
          } catch (_: InterruptedException) {
            break
          } catch (_: Exception) {
            Thread.sleep(1000)
          }
        }
      } finally {
        loopActive.set(false)
        releaseSession()
      }
    }
  }

  private fun ensureSession(current: MediaProjection): Boolean {
    val metrics = DisplayMetrics()
    val window = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    @Suppress("DEPRECATION")
    window.defaultDisplay.getRealMetrics(metrics)
    val width = max(1, metrics.widthPixels)
    val height = max(1, metrics.heightPixels)
    val density = max(1, metrics.densityDpi)
    if (reader != null && virtualDisplay != null && width == captureWidth && height == captureHeight) {
      return true
    }
    val nextReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 3)
    val existing = virtualDisplay
    if (existing == null) {
      virtualDisplay = current.createVirtualDisplay(
        "trainer-companion-auto-iv",
        width,
        height,
        density,
        DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
        nextReader.surface,
        null,
        handler
      )
    } else {
      existing.resize(width, height, density)
      existing.surface = nextReader.surface
    }
    val old = reader
    reader = nextReader
    captureWidth = width
    captureHeight = height
    captureDensity = density
    old?.close()
    updateControl("Watching automatically. Open the appraisal in Pokémon GO.", false)
    return true
  }

  private fun grabLatestFrame(): Bitmap? {
    val current = reader ?: return null
    val image = try {
      current.acquireLatestImage()
    } catch (_: Exception) {
      null
    } ?: return null
    return try {
      val width = image.width
      val height = image.height
      val plane = image.planes[0]
      val pixelStride = plane.pixelStride
      val rowStride = plane.rowStride
      val rowPadding = rowStride - pixelStride * width
      val paddedWidth = max(width, width + rowPadding / pixelStride)
      val padded = Bitmap.createBitmap(paddedWidth, height, Bitmap.Config.ARGB_8888)
      padded.copyPixelsFromBuffer(plane.buffer)
      val frame = if (paddedWidth == width) padded else Bitmap.createBitmap(padded, 0, 0, width, height)
      if (frame !== padded) padded.recycle()
      frame
    } catch (_: Exception) {
      null
    } finally {
      image.close()
    }
  }

  private fun client(japanese: Boolean): TextRecognizer = if (japanese) {
    japaneseRecognizer ?: TextRecognition
      .getClient(JapaneseTextRecognizerOptions.Builder().build())
      .also { japaneseRecognizer = it }
  } else {
    recognizer ?: TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      .also { recognizer = it }
  }

  private fun readLines(header: Bitmap, japanese: Boolean): List<String> {
    val text = Tasks.await(
      client(japanese).process(InputImage.fromBitmap(header, 0)),
      6,
      TimeUnit.SECONDS
    )
    return text.textBlocks.flatMap { block -> block.lines.map { it.text } }
  }

  private fun hasAppraisalAnchors(joined: String): Boolean =
    joined.contains("cp") &&
      (joined.contains("appraisal") || joined.contains("appraise") || joined.contains("アセスメント"))

  /** Kana or kanji means the Latin pack may have read the wrong script. */
  private fun looksJapanese(lines: List<String>): Boolean = lines.any { line ->
    line.any { char -> char in '\u3040'..'\u30ff' || char in '\u4e00'..'\u9fff' }
  }

  private fun processFrame(current: MediaProjection, bitmap: Bitmap, now: Long) {
    // Species, CP and the Appraise label all live in the top third. Cropping
    // there keeps continuous capture cheap; bars are sampled from the full
    // frame below, so no appraisal geometry is lost.
    val headerTop = (bitmap.height * 0.06).toInt().coerceIn(0, bitmap.height - 1)
    val headerHeight = ((0.38 - 0.06) * bitmap.height).toInt()
      .coerceIn(1, bitmap.height - headerTop)
    val header = Bitmap.createBitmap(bitmap, 0, headerTop, bitmap.width, headerHeight)
    val read = try {
      var lines = readLines(header, false)
      var joined = lines.joinToString(" ").lowercase()
      // Retry once with the Japanese pack only when the Latin pass returned
      // kana/kanji or no text at all. A readable English frame never pays a
      // second OCR pass.
      if (looksJapanese(lines) || lines.isEmpty()) {
        val japaneseLines = try {
          readLines(header, true)
        } catch (_: Exception) {
          emptyList()
        }
        val japaneseJoined = japaneseLines.joinToString(" ").lowercase()
        if (japaneseLines.isNotEmpty() &&
          (hasAppraisalAnchors(japaneseJoined) || !hasAppraisalAnchors(joined))
        ) {
          lines = japaneseLines
          joined = japaneseJoined
        }
      }
      lines to joined
    } catch (_: Exception) {
      return
    } finally {
      header.recycle()
    }
    val lines = read.first
    val joined = read.second
    // Skip the expensive solver unless both appraisal anchors are in the OCR.
    if (!hasAppraisalAnchors(joined)) {
      if (now - lastMissAt > 15_000) {
        lastMissAt = now
        updateControl("Watching automatically. Open the appraisal in Pokémon GO.", false)
      }
      return
    }
    val result = AutoIvScanner.scan(bitmap, lines, "android-appraisal-v3")
    if (result == null) {
      if (now - lastMissAt > 10_000) {
        lastMissAt = now
        updateControl("An appraisal is on screen but the read was incomplete. Hold still for a moment.", false)
      }
      return
    }

    val key = "${result.form.id}:${result.cp}:${result.atk}:${result.def}:${result.sta}:${result.levelX2}"
    if (key == lastResultKey && now - lastResultAt < RESULT_COOLDOWN_MS) return
    lastResultKey = key
    lastResultAt = now

    enqueueResult(result.toJson(System.currentTimeMillis()))
    if (notificationsEnabled()) {
      postResult(result)
    } else {
      updateControl("${result.form.nameEn} ${result.percent}% is ready. Open Trainer Companion to review.", true)
    }
    // The projection stays attached so the next Pokémon is read without any
    // button press.
    if (projection !== current) stopSelf()
  }

  /**
   * A cheap 16x24 luminance fingerprint. A static appraisal screen is skipped;
   * a new Pokémon or a changed bar animates the fingerprint.
   */
  private fun frameKey(bitmap: Bitmap): Long {
    var hash = -0x340d631b7bdddcdbL
    val columns = 16
    val rows = 24
    for (row in 0 until rows) {
      val y = ((row + 0.5) / rows * bitmap.height).toInt().coerceIn(0, bitmap.height - 1)
      for (column in 0 until columns) {
        val x = ((column + 0.5) / columns * bitmap.width).toInt().coerceIn(0, bitmap.width - 1)
        val pixel = bitmap.getPixel(x, y)
        val r = (pixel shr 16 and 0xff) / 32
        val g = (pixel shr 8 and 0xff) / 32
        val b = (pixel and 0xff) / 32
        hash = hash * 31 + (r * 36 + g * 6 + b)
      }
    }
    return hash
  }

  private fun enqueueResult(raw: String) {
    synchronized(resultLock) {
      val prefs = prefs()
      val queue = try {
        JSONArray(prefs.getString(KEY_RESULT_QUEUE, "[]") ?: "[]")
      } catch (_: Exception) {
        JSONArray()
      }
      queue.put(JSONObject(raw))
      while (queue.length() > MAX_QUEUE) queue.remove(0)
      prefs.edit().putString(KEY_RESULT_QUEUE, queue.toString()).apply()
    }
  }

  private fun prefs() = getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun notificationsEnabled() = prefs().getBoolean(KEY_NOTIFY, true)

  private fun createChannels() {
    if (Build.VERSION.SDK_INT < 26) return
    val manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL_CONTROL, "Auto IV capture", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Continuous on-device screen reading controls"
        setShowBadge(false)
      }
    )
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL_RESULTS, "Auto IV results", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "IV results while Pokémon GO stays open"
      }
    )
  }

  private fun controlNotification(text: String, withScanAction: Boolean): Notification {
    val builder = baseBuilder(CHANNEL_CONTROL, "Auto IV watching", text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
    if (withScanAction) builder.addAction(0, "Scan now", serviceIntent(ACTION_CAPTURE, 2))
    builder.addAction(0, "Stop", serviceIntent(ACTION_STOP, 3))
    return builder.build()
  }

  private fun postResult(result: AutoResult) {
    val title = "${result.form.nameEn} ${result.percent}% · ${result.atk}/${result.def}/${result.sta}"
    val body = "CP ${result.cp} · L${result.levelX2 / 2.0} · read on-device"
    val builder = baseBuilder(CHANNEL_RESULTS, title, body)
      .setAutoCancel(true)
      .setPriority(Notification.PRIORITY_HIGH)
      .setContentIntent(openAppIntent())
      .addAction(0, "Scan now", serviceIntent(ACTION_CAPTURE, 4))
    notificationManager().notify(RESULT_ID, builder.build())
    updateControl("${result.form.nameEn} ${result.percent}% ready. Keep playing — next appraisal is read automatically.", true)
  }

  private fun updateControl(text: String, withScanAction: Boolean) {
    if (text == lastControlText) return
    lastControlText = text
    notificationManager().notify(CONTROL_ID, controlNotification(text, withScanAction))
  }

  private fun baseBuilder(channel: String, title: String, text: String): Notification.Builder {
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
    // Notification small icons must be a monochrome resource. The launcher
    // adaptive icon is not valid here, so use the platform camera glyph.
    val icon = android.R.drawable.ic_menu_camera
    return builder
      .setSmallIcon(icon)
      .setContentTitle(title)
      .setContentText(text)
      .setStyle(Notification.BigTextStyle().bigText(text))
      .setContentIntent(openAppIntent())
  }

  private fun openAppIntent(): PendingIntent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    return PendingIntent.getActivity(
      this,
      1,
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun serviceIntent(action: String, request: Int): PendingIntent {
    val intent = Intent(this, AutoIvService::class.java).setAction(action)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return if (action == ACTION_CAPTURE && Build.VERSION.SDK_INT >= 26) {
      PendingIntent.getForegroundService(this, request, intent, flags)
    } else {
      PendingIntent.getService(this, request, intent, flags)
    }
  }

  private fun startForegroundCompat(notification: Notification) {
    if (Build.VERSION.SDK_INT >= 29) {
      startForeground(CONTROL_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
    } else {
      startForeground(CONTROL_ID, notification)
    }
  }

  private fun notificationManager() = getSystemService(NotificationManager::class.java)

  private fun releaseSession() {
    try {
      virtualDisplay?.release()
    } catch (_: Exception) {
      // The display may already be gone with the projection.
    }
    virtualDisplay = null
    try {
      reader?.close()
    } catch (_: Exception) {
      // The reader may already be closed by a projection teardown.
    }
    reader = null
    captureWidth = 0
    captureHeight = 0
    captureDensity = 0
  }

  override fun onDestroy() {
    running = false
    loopActive.set(false)
    AutoIvScanner.bitmapContext = null
    projectionCallback?.let { projection?.unregisterCallback(it) }
    projection?.stop()
    projection = null
    releaseSession()
    worker.shutdownNow()
    thread?.quitSafely()
    try {
      recognizer?.close()
      japaneseRecognizer?.close()
    } catch (_: Exception) {
      // The worker may already be tearing down the ML Kit client.
    }
    recognizer = null
    japaneseRecognizer = null
    if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  companion object {
    const val ACTION_START = "expo.modules.visionocr.AUTO_IV_START"
    const val ACTION_CAPTURE = "expo.modules.visionocr.AUTO_IV_CAPTURE"
    const val ACTION_STOP = "expo.modules.visionocr.AUTO_IV_STOP"
    const val EXTRA_RESULT_CODE = "resultCode"
    const val EXTRA_RESULT_DATA = "resultData"
    const val PREFS = "trainer_companion_auto_iv"
    const val KEY_LAST_RESULT = "last_result"
    const val KEY_RESULT_QUEUE = "result_queue"
    const val KEY_NOTIFY = "notify"
    const val CHANNEL_CONTROL = "trainer_companion_auto_iv_control"
    const val CHANNEL_RESULTS = "trainer_companion_auto_iv_results"
    const val CONTROL_ID = 4101
    const val RESULT_ID = 4102
    const val MAX_QUEUE = 20
    const val FRAME_INTERVAL_MS = 850L
    const val SCAN_INTERVAL_MS = 1100L
    const val RESULT_COOLDOWN_MS = 30_000L

    /** Shared with VisionOcrModule so queue reads and writes cannot race. */
    val resultLock = Any()

    @Volatile
    var running: Boolean = false
  }
}
