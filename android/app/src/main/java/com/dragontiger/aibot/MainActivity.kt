package com.dragontiger.aibot

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var apiBaseUrl: String = ""

    private val overlayPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        notifyBridgeState()
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        notifyBridgeState()
    }

    private val screenCaptureLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val svcIntent = Intent(this, ScreenCaptureOverlayService::class.java).apply {
                action = ScreenCaptureOverlayService.ACTION_START
                putExtra(ScreenCaptureOverlayService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(ScreenCaptureOverlayService.EXTRA_PROJECTION_DATA, result.data)
                putExtra(ScreenCaptureOverlayService.EXTRA_API_BASE_URL, apiBaseUrl)
            }
            ContextCompat.startForegroundService(this, svcIntent)
        }
        notifyBridgeState()
    }

    companion object {
        @Volatile
        private var instanceRef: MainActivity? = null

        fun dispatchOutcomeToWeb(outcome: String, dragonCard: String?, tigerCard: String?, confidence: Int) {
            val activity = instanceRef ?: return
            val payload = JSONObject().apply {
                put("outcome", outcome)
                put("dragonCard", dragonCard ?: JSONObject.NULL)
                put("tigerCard", tigerCard ?: JSONObject.NULL)
                put("confidence", confidence)
            }.toString()
            activity.runOnUiThread {
                activity.webView.evaluateJavascript(
                    "window.__onAndroidOutcome && window.__onAndroidOutcome($payload);",
                    null
                )
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instanceRef = this

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(getColor(R.color.dt_canvas))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.mediaPlaybackRequiresUserGesture = false

            addJavascriptInterface(AndroidBridge(this@MainActivity), "AndroidBridge")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    notifyBridgeState()
                }
            }
        }

        setContentView(webView)
        requestNotificationPermissionIfNeeded()

        // Serve bundled React/Vite production build via secure virtual origin
        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
    }

    override fun onResume() {
        super.onResume()
        instanceRef = this
        notifyBridgeState()
    }

    override fun onDestroy() {
        if (instanceRef === this) {
            instanceRef = null
        }
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    private fun notifyBridgeState() {
        val state = JSONObject().apply {
            put("isNativeApk", true)
            put("hasOverlayPermission", Settings.canDrawOverlays(this@MainActivity))
            put("captureRunning", ScreenCaptureOverlayService.isRunning)
            put("apiBaseUrl", apiBaseUrl)
        }.toString()
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__onAndroidBridgeState && window.__onAndroidBridgeState($state);",
                null
            )
        }
    }

    inner class AndroidBridge(private val context: Context) {

        @JavascriptInterface
        fun isNativeApk(): Boolean = true

        @JavascriptInterface
        fun hasOverlayPermission(): Boolean = Settings.canDrawOverlays(context)

        @JavascriptInterface
        fun isCaptureRunning(): Boolean = ScreenCaptureOverlayService.isRunning

        @JavascriptInterface
        fun setApiBaseUrl(url: String) {
            val trimmed = url.trim().trimEnd('/')
            if (trimmed.isEmpty() || trimmed.startsWith("https://")) {
                apiBaseUrl = trimmed
                notifyBridgeState()
            }
        }

        @JavascriptInterface
        fun requestOverlayPermission() {
            runOnUiThread {
                if (!Settings.canDrawOverlays(context)) {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:${context.packageName}")
                    )
                    overlayPermissionLauncher.launch(intent)
                } else {
                    notifyBridgeState()
                }
            }
        }

        @JavascriptInterface
        fun startScreenCapture() {
            runOnUiThread {
                val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                screenCaptureLauncher.launch(mgr.createScreenCaptureIntent())
            }
        }

        @JavascriptInterface
        fun stopScreenCapture() {
            runOnUiThread {
                val svcIntent = Intent(context, ScreenCaptureOverlayService::class.java).apply {
                    action = ScreenCaptureOverlayService.ACTION_STOP
                }
                context.startService(svcIntent)
                notifyBridgeState()
            }
        }

        @JavascriptInterface
        fun updateOverlayPrediction(label: String, confidence: Int, lowConfidence: Boolean) {
            ScreenCaptureOverlayService.updateHud(label, confidence, lowConfidence)
        }

        @JavascriptInterface
        fun openOverlayOnly() {
            runOnUiThread {
                if (!Settings.canDrawOverlays(context)) {
                    requestOverlayPermission()
                    return@runOnUiThread
                }
                val svcIntent = Intent(context, ScreenCaptureOverlayService::class.java).apply {
                    action = ScreenCaptureOverlayService.ACTION_SHOW_OVERLAY
                }
                ContextCompat.startForegroundService(context, svcIntent)
                notifyBridgeState()
            }
        }
    }
}
