package com.dragontiger.aibot

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.Base64
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class ScreenCaptureOverlayService : Service() {

    companion object {
        const val ACTION_START = "com.dragontiger.aibot.START_CAPTURE"
        const val ACTION_STOP = "com.dragontiger.aibot.STOP_CAPTURE"
        const val ACTION_SHOW_OVERLAY = "com.dragontiger.aibot.SHOW_OVERLAY"
        const val EXTRA_RESULT_CODE = "RESULT_CODE"
        const val EXTRA_PROJECTION_DATA = "PROJECTION_DATA"
        const val EXTRA_API_BASE_URL = "API_BASE_URL"

        private const val CHANNEL_ID = "dt_ai_monitor_channel"
        private const val NOTIFICATION_ID = 101

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        private var currentService: ScreenCaptureOverlayService? = null

        fun updateHud(label: String, confidence: Int, lowConfidence: Boolean) {
            currentService?.updateOverlayText(label, confidence, lowConfidence)
        }
    }

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var windowManager: WindowManager? = null
    private var overlayView: View? = null
    private var titleText: TextView? = null
    private var subText: TextView? = null

    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()
    private var apiBaseUrl: String = ""
    private var lastScanTimeMs: Long = 0L

    private val scanRunnable = object : Runnable {
        override fun run() {
            if (!isRunning) return
            tryCaptureFrame()
            mainHandler.postDelayed(this, 5000L)
        }
    }

    override fun onCreate() {
        super.onCreate()
        currentService = this
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelfClean()
                return START_NOT_STICKY
            }

            ACTION_SHOW_OVERLAY -> {
                startForegroundCompat(includeMediaProjection = false)
                showFloatingOverlay()
                return START_STICKY
            }

            ACTION_START -> {
                apiBaseUrl = intent.getStringExtra(EXTRA_API_BASE_URL).orEmpty()
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                val projectionData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_PROJECTION_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_PROJECTION_DATA)
                }

                startForegroundCompat(includeMediaProjection = true)

                if (resultCode == Activity.RESULT_OK && projectionData != null) {
                    val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                    mediaProjection = mgr.getMediaProjection(resultCode, projectionData)
                    setupVirtualDisplay()
                    isRunning = true
                    mainHandler.postDelayed(scanRunnable, 2000L)
                }

                showFloatingOverlay()
                return START_STICKY
            }
        }
        return START_NOT_STICKY
    }

    private fun startForegroundCompat(includeMediaProjection: Boolean) {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && includeMediaProjection) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun createNotificationChannel() {
        val mgr = getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.overlay_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.overlay_channel_desc)
        }
        mgr.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val pendingOpen = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = Intent(this, ScreenCaptureOverlayService::class.java).apply {
            action = ACTION_STOP
        }
        val pendingStop = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_vector)
            .setContentTitle(getString(R.string.app_name))
            .setContentText("Floating HUD active")
            .setOngoing(true)
            .setContentIntent(pendingOpen)
            .addAction(0, "Stop", pendingStop)
            .build()
    }

    private fun setupVirtualDisplay() {
        val metrics = DisplayMetrics()
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealMetrics(metrics)
        val width = (metrics.widthPixels / 2).coerceAtLeast(360)
        val height = (metrics.heightPixels / 2).coerceAtLeast(640)

        imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        virtualDisplay = mediaProjection?.createVirtualDisplay(
            "DragonTigerCapture",
            width,
            height,
            metrics.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader?.surface,
            null,
            mainHandler
        )
    }

    private fun tryCaptureFrame() {
        val now = System.currentTimeMillis()
        if (apiBaseUrl.isBlank() || now - lastScanTimeMs < 4000L) return
        val reader = imageReader ?: return
        val image = reader.acquireLatestImage() ?: return
        lastScanTimeMs = now

        try {
            val plane = image.planes[0]
            val buffer = plane.buffer
            val pixelStride = plane.pixelStride
            val rowStride = plane.rowStride
            val rowPadding = rowStride - pixelStride * image.width

            val bitmap = Bitmap.createBitmap(
                image.width + rowPadding / pixelStride,
                image.height,
                Bitmap.Config.ARGB_8888
            )
            bitmap.copyPixelsFromBuffer(buffer)
            val cropped = Bitmap.createBitmap(bitmap, 0, 0, image.width, image.height)

            val out = ByteArrayOutputStream()
            cropped.compress(Bitmap.CompressFormat.JPEG, 72, out)
            val base64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)

            bitmap.recycle()
            cropped.recycle()

            ioExecutor.execute { postFrameToServer(base64) }
        } catch (_: Exception) {
            // Skip malformed frame silently
        } finally {
            image.close()
        }
    }

    private fun postFrameToServer(base64Jpeg: String) {
        try {
            val endpoint = URL("$apiBaseUrl/api/recognize-frame")
            val conn = (endpoint.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8000
                readTimeout = 12000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
            val body = JSONObject().apply {
                put("imageBase64", base64Jpeg)
                put("mimeType", "image/jpeg")
            }.toString()

            conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }

            if (conn.responseCode in 200..299) {
                val respText = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(respText)
                val detected = json.optBoolean("detected", false)
                val outcome = json.optString("outcome", "")
                if (detected && (outcome == "DRAGON" || outcome == "TIGER" || outcome == "TIE")) {
                    val dCard = json.optString("dragonCard", "").ifBlank { null }
                    val tCard = json.optString("tigerCard", "").ifBlank { null }
                    val conf = json.optInt("confidence", 0)
                    MainActivity.dispatchOutcomeToWeb(outcome, dCard, tCard, conf)
                    updateOverlayText("Detected: $outcome", conf, conf < 60)
                }
            }
            conn.disconnect()
        } catch (_: Exception) {
            // Network timeout; retry on next cadence
        }
    }

    private fun showFloatingOverlay() {
        if (overlayView != null || !Settings.canDrawOverlays(this)) return
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(28, 20, 28, 20)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#EE111923"))
                setStroke(2, Color.parseColor("#2E4057"))
                cornerRadius = 24f
            }
        }

        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val title = TextView(this).apply {
            text = "DT AI Overlay"
            setTextColor(Color.parseColor("#E8EEF5"))
            textSize = 13f
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val closeBtn = Button(this).apply {
            text = "×"
            setTextColor(Color.parseColor("#9FB0C3"))
            setBackgroundColor(Color.TRANSPARENT)
            textSize = 15f
            setPadding(8, 0, 8, 0)
            setOnClickListener { stopSelfClean() }
        }
        headerRow.addView(title)
        headerRow.addView(closeBtn)

        val signal = TextView(this).apply {
            text = "Ready"
            setTextColor(Color.parseColor("#E8EEF5"))
            textSize = 16f
        }
        val details = TextView(this).apply {
            text = "Tap D / T / X to log"
            setTextColor(Color.parseColor("#9FB0C3"))
            textSize = 11f
        }
        titleText = signal
        subText = details

        val btnRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, 14, 0, 0)
        }
        fun makeQuickBtn(label: String, outcome: String, hexColor: String): Button {
            return Button(this).apply {
                text = label
                textSize = 11f
                setTextColor(Color.parseColor(hexColor))
                background = GradientDrawable().apply {
                    setColor(Color.parseColor("#16202C"))
                    setStroke(2, Color.parseColor(hexColor))
                    cornerRadius = 12f
                }
                layoutParams = LinearLayout.LayoutParams(0, 84, 1f).apply {
                    marginEnd = if (label == "X") 0 else 8
                }
                setOnClickListener {
                    MainActivity.dispatchOutcomeToWeb(outcome, null, null, 100)
                }
            }
        }
        btnRow.addView(makeQuickBtn("D", "DRAGON", "#E04F5F"))
        btnRow.addView(makeQuickBtn("T", "TIGER", "#E6A23C"))
        btnRow.addView(makeQuickBtn("X", "TIE", "#2CA87F"))

        container.addView(headerRow)
        container.addView(signal)
        container.addView(details)
        container.addView(btnRow)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = 40
            y = 180
        }

        // Enable dragging the overlay across the screen
        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f
        headerRow.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = initialX + (event.rawX - touchX).toInt()
                    params.y = initialY + (event.rawY - touchY).toInt()
                    windowManager?.updateViewLayout(container, params)
                    true
                }
                else -> false
            }
        }

        overlayView = container
        windowManager?.addView(container, params)
    }

    private fun updateOverlayText(label: String, confidence: Int, lowConfidence: Boolean) {
        mainHandler.post {
            titleText?.text = label
            subText?.text = if (lowConfidence) {
                "Conf ${confidence}% · Low evidence"
            } else {
                "Conf ${confidence}% · Estimate only"
            }
            subText?.setTextColor(
                Color.parseColor(if (lowConfidence) "#E6A23C" else "#9FB0C3")
            )
        }
    }

    private fun stopSelfClean() {
        isRunning = false
        mainHandler.removeCallbacks(scanRunnable)
        overlayView?.let {
            try {
                windowManager?.removeView(it)
            } catch (_: Exception) {
            }
        }
        overlayView = null
        virtualDisplay?.release()
        virtualDisplay = null
        imageReader?.close()
        imageReader = null
        mediaProjection?.stop()
        mediaProjection = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        if (currentService === this) {
            currentService = null
        }
        stopSelfClean()
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
