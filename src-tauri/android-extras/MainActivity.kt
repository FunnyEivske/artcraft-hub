package com.openart.hub

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.system.Os
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.File

class MainActivity : TauriActivity() {

  companion object {
    private const val UPDATE_CHANNEL_ID = "openart_updates"
    private const val UPDATE_NOTIFICATION_ID = 2001
  }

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
    ensureUpdateChannel()
  }

  private fun ensureUpdateChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      try {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channel = NotificationChannel(
          UPDATE_CHANNEL_ID,
          "OpenArt Updates",
          NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
          description = "Optional notifications when new OpenArt Hub or studio app versions are available."
        }
        manager.createNotificationChannel(channel)
      } catch (_: Throwable) {
      }
    }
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
    fun getInstalledVersionCode(pkg: String): Long {
      if (pkg.isBlank()) return -1L
      return try {
        @Suppress("DEPRECATION")
        val info = packageManager.getPackageInfo(pkg, 0)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          info.longVersionCode
        } else {
          @Suppress("DEPRECATION")
          info.versionCode.toLong()
        }
      } catch (_: Throwable) {
        -1L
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
    fun isInstalledFromPlayStore(pkg: String): Boolean {
      if (pkg.isBlank()) return false
      return try {
        val installer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          packageManager.getInstallSourceInfo(pkg).installingPackageName
        } else {
          @Suppress("DEPRECATION")
          packageManager.getInstallerPackageName(pkg)
        }
        installer == "com.android.vending"
      } catch (_: Throwable) {
        false
      }
    }

    @JavascriptInterface
    fun openPlayStore(pkg: String): Boolean {
      if (pkg.isBlank()) return false
      return try {
        val marketIntent = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$pkg")).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(marketIntent)
        true
      } catch (_: Throwable) {
        try {
          val webIntent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("https://play.google.com/store/apps/details?id=$pkg")
          ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          startActivity(webIntent)
          true
        } catch (_: Throwable) {
          false
        }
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

    @JavascriptInterface
    fun canPostNotifications(): Boolean {
      return try {
        val enabled = NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          val granted = ContextCompat.checkSelfPermission(
            this@MainActivity,
            Manifest.permission.POST_NOTIFICATIONS
          ) == PackageManager.PERMISSION_GRANTED
          enabled && granted
        } else {
          enabled
        }
      } catch (_: Throwable) {
        false
      }
    }

    @JavascriptInterface
    fun requestNotificationPermission(): Boolean {
      return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          val granted = ContextCompat.checkSelfPermission(
            this@MainActivity,
            Manifest.permission.POST_NOTIFICATIONS
          ) == PackageManager.PERMISSION_GRANTED
          if (!granted) {
            runOnUiThread {
              requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS)) { }
            }
            return true
          }
        }
        canPostNotifications()
      } catch (_: Throwable) {
        false
      }
    }

    @JavascriptInterface
    fun openNotificationSettings(): Boolean {
      return try {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
        } else {
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:$packageName")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
        }
        startActivity(intent)
        true
      } catch (_: Throwable) {
        try {
          val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:$packageName")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          startActivity(fallback)
          true
        } catch (_: Throwable) {
          false
        }
      }
    }

    @JavascriptInterface
    fun showUpdateNotification(title: String, body: String): Boolean {
      if (!canPostNotifications()) return false
      return try {
        ensureUpdateChannel()
        val launchIntent = Intent(this@MainActivity, MainActivity::class.java).apply {
          flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
          this@MainActivity,
          UPDATE_NOTIFICATION_ID,
          launchIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this@MainActivity, UPDATE_CHANNEL_ID)
          .setSmallIcon(applicationInfo.icon)
          .setContentTitle(title)
          .setContentText(body)
          .setStyle(NotificationCompat.BigTextStyle().bigText(body))
          .setAutoCancel(true)
          .setContentIntent(pendingIntent)
          .setPriority(NotificationCompat.PRIORITY_DEFAULT)
          .build()
        NotificationManagerCompat.from(this@MainActivity).notify(UPDATE_NOTIFICATION_ID, notification)
        true
      } catch (_: Throwable) {
        false
      }
    }
  }
}
