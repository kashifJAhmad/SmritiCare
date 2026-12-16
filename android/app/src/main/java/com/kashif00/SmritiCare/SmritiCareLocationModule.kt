package com.kashif00.SmritiCare

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class SmritiCareLocationModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "SmritiCareLocation"

  @ReactMethod
  fun startTracking(token: String, userId: String, apiBaseUrl: String, promise: Promise) {
    try {
      if (token.isBlank() || userId.isBlank() || apiBaseUrl.isBlank()) {
        promise.reject("LOCATION_CONFIG", "Location tracking configuration is incomplete.")
        return
      }
      if (!hasLocationPermission()) {
        promise.reject("LOCATION_PERMISSION", "Foreground location permission is required.")
        return
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) != PackageManager.PERMISSION_GRANTED) {
        promise.reject("BACKGROUND_LOCATION_PERMISSION", "Allow SmritiCare location access all the time in Android Settings.")
        return
      }
      if (Build.VERSION.SDK_INT >= 33 &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        promise.reject("NOTIFICATION_PERMISSION", "Notification permission is required to show active location sharing.")
        return
      }

      val preferences = context.getSharedPreferences(LocationTrackingService.PREFERENCES, 0)
      val wasEnabled = preferences.getBoolean(LocationTrackingService.KEY_ENABLED, false)
      val previousUserId = preferences.getString(LocationTrackingService.KEY_USER_ID, null)
      if (previousUserId != null && previousUserId != userId) {
        preferences.edit().remove(LocationTrackingService.KEY_PENDING_RECORDS)
          .remove(LocationTrackingService.KEY_LAST_CAPTURED_AT)
          .remove(LocationTrackingService.KEY_LAST_UPLOADED_AT)
          .remove(LocationTrackingService.KEY_SESSION_ID)
          .apply()
      }
      preferences.edit()
        .putBoolean(LocationTrackingService.KEY_ENABLED, true)
        .putString(LocationTrackingService.KEY_TOKEN, token)
        .putString(LocationTrackingService.KEY_USER_ID, userId)
        .putString(LocationTrackingService.KEY_API_BASE_URL, apiBaseUrl.trimEnd('/'))
        .apply()
      if (!wasEnabled || preferences.getString(LocationTrackingService.KEY_SESSION_ID, null).isNullOrBlank()) {
        preferences.edit().putString(LocationTrackingService.KEY_SESSION_ID, java.util.UUID.randomUUID().toString()).apply()
      }

      val intent = Intent(context, LocationTrackingService::class.java).setAction(LocationTrackingService.ACTION_START)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("LOCATION_START_FAILED", "SmritiCare could not start background location sharing.", error)
    }
  }

  @ReactMethod
  fun stopTracking(promise: Promise) {
    try {
      context.getSharedPreferences(LocationTrackingService.PREFERENCES, 0).edit()
        .putBoolean(LocationTrackingService.KEY_ENABLED, false)
        .remove(LocationTrackingService.KEY_TOKEN)
        .remove(LocationTrackingService.KEY_USER_ID)
        .remove(LocationTrackingService.KEY_SESSION_ID)
        .remove(LocationTrackingService.KEY_PENDING_RECORDS)
        .putBoolean(LocationTrackingService.KEY_RUNNING, false)
        .apply()
      context.stopService(Intent(context, LocationTrackingService::class.java))
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("LOCATION_STOP_FAILED", "SmritiCare could not stop location sharing.", error)
    }
  }

  @ReactMethod
  fun getTrackingStatus(promise: Promise) {
    val preferences = context.getSharedPreferences(LocationTrackingService.PREFERENCES, 0)
    val result = com.facebook.react.bridge.Arguments.createMap().apply {
      putBoolean("enabled", preferences.getBoolean(LocationTrackingService.KEY_ENABLED, false))
      putBoolean("running", preferences.getBoolean(LocationTrackingService.KEY_RUNNING, false))
      putString("lastUploadedAt", preferences.getString(LocationTrackingService.KEY_LAST_UPLOADED_AT, null))
      putInt("pendingCount", LocationTrackingService.pendingCount(preferences))
      putString("status", preferences.getString(LocationTrackingService.KEY_STATUS, "Location sharing is off."))
    }
    promise.resolve(result)
  }

  @ReactMethod
  fun openBatterySettings(promise: Promise) {
    try {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
      } else Intent(Settings.ACTION_SETTINGS)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      promise.resolve(true)
    } catch (error: Exception) {
      try {
        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(fallback)
        promise.resolve(true)
      } catch (fallbackError: Exception) {
        promise.reject("BATTERY_SETTINGS_FAILED", "Could not open Android battery settings.", fallbackError)
      }
    }
  }

  private fun hasLocationPermission(): Boolean {
    val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    return fine || coarse
  }
}
