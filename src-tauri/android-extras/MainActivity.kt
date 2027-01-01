package com.openart.hub

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.system.Os
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.File

class MainActivity : TauriActivity() {

  private var currentBarDark: Boolean = true
  private var currentBarColor: Int = Color.parseColor("#16181f")

  override fun onCreate(savedInstanceState: Bundle?) {
    // Export writable internal app storage directories BEFORE Rust initializes.
    // On Android, HOME/XDG_DATA_HOME are unset so Rust's dirs::data_local_dir() returns None.
    try {
      Os.setenv("OPENART_HUB_FILES_DIR", filesDir.absolutePath, true)
      Os.setenv("OPENART_HUB_CACHE_DIR", cacheDir.absolutePath, true)
    } catch (_: Throwable) {
      // Fallback path in Rust still points to /data/user/0/com.openart.hub/files/ArtCraftHub
    }

    super.onCreate(savedInstanceState)

    // Ensure WebView content never renders underneath the status bar, clock,
    // notification icons, display cutout, or bottom gesture navigation bar.
    applySystemBarInsets()
    applyBarAppearance(isDark = true, colorInt = currentBarColor)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.setBackgroundColor(Color.parseColor("#0f1014"))
    webView.settings.apply {
      domStorageEnabled = true
      useWideViewPort = true
      loadWithOverviewMode = true
      builtInZoomControls = false
      displayZoomControls = false
      textZoom = 100
    }
    webView.addJavascriptInterface(OpenArtAndroidBridge(), "OpenArtAndroid")
    // Re-apply insets after WebView attaches to ensure Android 15/16 edge-to-edge padding sticks.
    webView.post { applySystemBarInsets() }
  }

  private fun applySystemBarInsets() {
    val content = findViewById<View>(android.R.id.content) ?: return
    content.setBackgroundColor(currentBarColor)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, windowInsets ->
      val bars = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      view.setBackgroundColor(currentBarColor)
      windowInsets
    }
    ViewCompat.requestApplyInsets(content)
  }

  @Suppress("DEPRECATION")
  private fun applyBarAppearance(isDark: Boolean, colorInt: Int) {
    currentBarDark = isDark
    currentBarColor = colorInt
    runOnUiThread {
      try {
        window.statusBarColor = colorInt
        window.navigationBarColor = colorInt
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !isDark
        controller.isAppearanceLightNavigationBars = !isDark
        findViewById<View>(android.R.id.content)?.setBackgroundColor(colorInt)
      } catch (_: Throwable) {
      }
    }
  }

  inner class OpenArtAndroidBridge {

    @JavascriptInterface
    fun isAndroid(): Boolean = true

    @JavascriptInterface
    fun getDeviceInfo(): String {
      return try {
        val dm = resources.displayMetrics
        JSONObject().apply {
          put("manufacturer", Build.MANUFACTURER ?: "")
          put("model", Build.MODEL ?: "")
          put("sdkInt", Build.VERSION.SDK_INT)
          put("widthPx", dm.widthPixels)
          put("heightPx", dm.heightPixels)
          put("density", dm.density)
          put("smallestWidthDp", resources.configuration.smallestScreenWidthDp)
          put("canInstallPackages", canInstallPackages())
        }.toString()
      } catch (_: Throwable) {
        "{}"
      }
    }

    @JavascriptInterface
    fun setSystemBars(isDark: Boolean, colorHex: String) {
      val parsed = try {
        Color.parseColor(colorHex)
      } catch (_: Throwable) {
        if (isDark) Color.parseColor("#16181f") else Color.parseColor("#ffffff")
      }
      applyBarAppearance(isDark, parsed)
    }

    @JavascriptInterface
    fun canInstallPackages(): Boolean {
      return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        try {
          packageManager.canRequestPackageInstalls()
        } catch (_: Throwable) {
          false
        }
      } else {
        true
      }
    }

    @JavascriptInterface
    fun openUnknownAppsSettings(): Boolean {
      return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          val intent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:$packageName")
          ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          startActivity(intent)
          true
        } else {
          false
        }
      } catch (_: Throwable) {
        false
      }
    }

    @JavascriptInterface
    fun installApk(apkPath: String): Boolean {
      return try {
        val file = File(apkPath)
        if (!file.exists() || !file.isFile) return false

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
          openUnknownAppsSettings()
          return false
        }

        val uri = FileProvider.getUriForFile(
          this@MainActivity,
          "${packageName}.fileprovider",
          file
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(uri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
        true
      } catch (_: Throwable) {
        false
      }
    }

    @JavascriptInterface
    fun isPackageInstalled(pkg: String): Boolean {
      if (pkg.isBlank()) return false
      return try {
        @Suppress("DEPRECATION")
        packageManager.getPackageInfo(pkg, 0)
        true
      } catch (_: Throwable) {
        false
      }
    }

    @JavascriptInterface
    fun getInstalledVersion(pkg: String): String {
      if (pkg.isBlank()) return ""
      return try {
        @Suppress("DEPRECATION")
        val info = packageManager.getPackageInfo(pkg, 0)
        info.versionName ?: ""
      } catch (_: Throwable) {
        ""
      }
    }

    @JavascriptInterface
    fun openApp(pkg: String): Boolean {
      if (pkg.isBlank()) return false
      return try {
        val intent = packageManager.getLaunchIntentForPackage(pkg) ?: return false
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivity(intent)
        true
      } catch (_: Throwable) {
        false
      }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String): Boolean {
      if (url.isBlank()) return false
      return try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
        true
      } catch (_: Throwable) {
        false
      }
    }
  }
}
