export const ANDROID_MANIFEST_SNIPPET = `<!-- app/src/main/AndroidManifest.xml -->
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.INTERNET" />
  <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />

  <application
    android:allowBackup="true"
    android:label="Dragon Tiger AI Bot"
    android:usesCleartextTraffic="false">

    <activity
      android:name=".MainActivity"
      android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
    </activity>

    <service
      android:name=".ScreenCaptureOverlayService"
      android:enabled="true"
      android:exported="false"
      android:foregroundServiceType="mediaProjection" />
  </application>
</manifest>`;

export const KOTLIN_BRIDGE_SNIPPET = `// app/src/main/java/com/dragontiger/aibot/ScreenCaptureOverlayService.kt
class ScreenCaptureOverlayService : Service() {
  private var mediaProjection: MediaProjection? = null
  private var imageReader: ImageReader? = null
  private var windowManager: WindowManager? = null
  private var overlayView: View? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notification = buildForegroundNotification("Monitoring table screen")
    startForeground(101, notification)

    val resultCode = intent?.getIntExtra("RESULT_CODE", Activity.RESULT_CANCELED)
      ?: Activity.RESULT_CANCELED
    val data = intent?.getParcelableExtra<Intent>("PROJECTION_DATA")
    if (resultCode == Activity.RESULT_OK && data != null) {
      val mgr = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      mediaProjection = mgr.getMediaProjection(resultCode, data)
      attachVirtualDisplay()
    }
    showFloatingOverlay()
    return START_STICKY
  }

  private fun sendFrameToWebBridge(base64Jpeg: String) {
    // POST base64Jpeg to your hosted /api/recognize-frame endpoint
    // then push recognized DRAGON / TIGER / TIE result into the WebView HUD.
  }

  override fun onBind(intent: Intent?): IBinder? = null
}`;

export const CAPACITOR_CONFIG_SNIPPET = `{
  "appId": "com.dragontiger.aibot",
  "appName": "Dragon Tiger AI Bot",
  "webDir": "dist",
  "server": {
    "androidScheme": "https",
    "cleartext": false
  },
  "android": {
    "allowMixedContent": false,
    "captureInput": true,
    "backgroundColor": "#0B1117"
  }
}`;
