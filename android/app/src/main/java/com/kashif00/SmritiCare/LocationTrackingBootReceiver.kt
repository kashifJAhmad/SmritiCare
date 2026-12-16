package com.kashif00.SmritiCare

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat

class LocationTrackingBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return

    val preferences = context.getSharedPreferences(LocationTrackingService.PREFERENCES, Context.MODE_PRIVATE)
    if (!preferences.getBoolean(LocationTrackingService.KEY_ENABLED, false)) return

    val hasForegroundPermission = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val hasBackgroundPermission = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
    val hasNotificationPermission = Build.VERSION.SDK_INT < 33 ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    if (!hasForegroundPermission || !hasBackgroundPermission || !hasNotificationPermission) {
      preferences.edit().putBoolean(LocationTrackingService.KEY_RUNNING, false)
        .putString(LocationTrackingService.KEY_STATUS, "Open SmritiCare to review location and notification permissions.")
        .apply()
      return
    }

    try {
      val serviceIntent = Intent(context, LocationTrackingService::class.java).setAction(LocationTrackingService.ACTION_START)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(serviceIntent) else context.startService(serviceIntent)
    } catch (_: Exception) {
      preferences.edit().putBoolean(LocationTrackingService.KEY_RUNNING, false)
        .putString(LocationTrackingService.KEY_STATUS, "Open SmritiCare to resume location sharing after restart.")
        .apply()
    }
  }
}
