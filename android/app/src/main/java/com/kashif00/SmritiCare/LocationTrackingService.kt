package com.kashif00.SmritiCare

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.Executors

class LocationTrackingService : Service(), LocationListener {
  companion object {
    const val PREFERENCES = "smriticcare_location_tracking"
    const val ACTION_START = "com.kashif00.SmritiCare.LOCATION_START"
    const val ACTION_STOP = "com.kashif00.SmritiCare.LOCATION_STOP"
    const val KEY_ENABLED = "enabled"
    const val KEY_RUNNING = "running"
    const val KEY_TOKEN = "token"
    const val KEY_USER_ID = "user_id"
    const val KEY_API_BASE_URL = "api_base_url"
    const val KEY_SESSION_ID = "session_id"
    const val KEY_LAST_CAPTURED_AT = "last_captured_at"
    const val KEY_LAST_UPLOADED_AT = "last_uploaded_at"
    const val KEY_PENDING_RECORDS = "pending_records"
    const val KEY_STATUS = "status"
    private const val NOTIFICATION_CHANNEL = "smriticare_location_sharing"
    private const val NOTIFICATION_ID = 4817
    private const val CAPTURE_TARGET_MS = 5 * 60 * 1000L
    private const val MAX_PENDING_RECORDS = 500

    fun pendingCount(preferences: android.content.SharedPreferences): Int = try {
      JSONArray(preferences.getString(KEY_PENDING_RECORDS, "[]")).length()
    } catch (_: Exception) { 0 }
  }

  private val handler = Handler(Looper.getMainLooper())
  private val networkExecutor = Executors.newSingleThreadExecutor()
  private var locationManager: LocationManager? = null
  private var listenerRegistered = false
  private val queueLock = Any()

  private val retryRunnable = object : Runnable {
    override fun run() {
      queueUpload()
      if (isEnabled()) handler.postDelayed(this, CAPTURE_TARGET_MS)
    }
  }

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      disableAndStop(clearQueue = true)
      return START_NOT_STICKY
    }
    if (!isEnabled() || !hasRequiredPermissions()) {
      updateStatus("Location sharing is off or required Android permissions are missing.", running = false)
      stopSelf(startId)
      return START_NOT_STICKY
    }
    try {
      startAsForeground()
      startLocationUpdates()
      updateStatus("Location sharing is active. Updates target about every five minutes.", running = true)
      queueUpload()
      handler.removeCallbacks(retryRunnable)
      handler.postDelayed(retryRunnable, CAPTURE_TARGET_MS)
    } catch (error: SecurityException) {
      updateStatus("Location permission was removed. Open SmritiCare to review permissions.", running = false)
      stopSelf(startId)
      return START_NOT_STICKY
    } catch (error: Exception) {
      updateStatus("Location service could not start. Check GPS and Android battery settings.", running = false)
      stopSelf(startId)
      return START_NOT_STICKY
    }
    return START_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onLocationChanged(location: Location) {
    if (!isEnabled() || !hasRequiredPermissions()) return
    val now = System.currentTimeMillis()
    val previousCapture = getPreferences().getLong(KEY_LAST_CAPTURED_AT, 0L)
    val sincePreviousCapture = now - previousCapture
    if (previousCapture > 0L && sincePreviousCapture in 0 until (CAPTURE_TARGET_MS - 5_000L)) return
    if (location.latitude !in -90.0..90.0 || location.longitude !in -180.0..180.0) return

    val preferences = getPreferences()
    val id = UUID.randomUUID().toString()
    val timestamp = isoTimestamp(if (location.time > 0) location.time else System.currentTimeMillis())
    val record = JSONObject().apply {
      put("id", id)
      put("latitude", location.latitude)
      put("longitude", location.longitude)
      if (location.hasAccuracy()) put("accuracy", location.accuracy.toDouble()) else put("accuracy", JSONObject.NULL)
      put("recordedAt", timestamp)
      put("source", "android-background-service")
      put("sessionId", preferences.getString(KEY_SESSION_ID, "background") ?: "background")
    }

    synchronized(queueLock) {
      val queued = safeQueue()
      if (!containsId(queued, id)) queued.put(record)
      while (queued.length() > MAX_PENDING_RECORDS) queued.remove(0)
      preferences.edit().putString(KEY_PENDING_RECORDS, queued.toString()).putLong(KEY_LAST_CAPTURED_AT, now).apply()
    }
    updateNotification("Location updated ${Date(location.time).let { SimpleDateFormat("h:mm a", Locale.getDefault()).format(it) }}")
    queueUpload()
  }

  @Suppress("DEPRECATION")
  override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) = Unit

  override fun onProviderEnabled(provider: String) {
    updateStatus("GPS is available. Location sharing is active.", running = true)
  }

  override fun onProviderDisabled(provider: String) {
    val manager = locationManager
    val available = manager?.getProviders(true)?.any { it == LocationManager.GPS_PROVIDER || it == LocationManager.NETWORK_PROVIDER } == true
    if (!available) updateStatus("Turn on Android Location to resume sharing.", running = true)
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // Keep the foreground service running when the user swipes the app task away.
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (listenerRegistered) {
      try { locationManager?.removeUpdates(this) } catch (_: Exception) { }
      listenerRegistered = false
    }
    updateStatus("Location tracking service is paused.", running = false)
    networkExecutor.shutdown()
    super.onDestroy()
  }

  private fun startAsForeground() {
    val notification = buildNotification("Preparing a location update")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun startLocationUpdates() {
    if (listenerRegistered) return
    val manager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
    locationManager = manager
    val fineAllowed = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val providers = if (fineAllowed) listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER) else listOf(LocationManager.NETWORK_PROVIDER)
    var registered = false
    for (provider in providers) {
      try {
        if (!manager.isProviderEnabled(provider)) continue
        manager.requestLocationUpdates(provider, CAPTURE_TARGET_MS, 0f, this, Looper.getMainLooper())
        registered = true
      } catch (_: IllegalArgumentException) {
        // This device may not provide the selected provider.
      }
    }
    if (!registered) throw IllegalStateException("No Android location provider is enabled.")
    listenerRegistered = true
  }

  private fun queueUpload() {
    if (!isEnabled() || networkExecutor.isShutdown) return
    networkExecutor.execute { flushPendingRecords() }
  }

  private fun flushPendingRecords() {
    val preferences = getPreferences()
    val userId = preferences.getString(KEY_USER_ID, null) ?: return
    val token = preferences.getString(KEY_TOKEN, null) ?: return
    val baseUrl = preferences.getString(KEY_API_BASE_URL, null) ?: return
    val snapshot = synchronized(queueLock) { safeQueue() }
    var authenticationExpired = false

    for (index in 0 until snapshot.length()) {
      val record = snapshot.optJSONObject(index) ?: continue
      val responseCode = try { uploadRecord(baseUrl, token, record) } catch (_: Exception) { null }
      when {
        responseCode != null && responseCode in 200..299 -> {
          removeRecord(record.optString("id"))
          preferences.edit().putString(KEY_LAST_UPLOADED_AT, record.optString("recordedAt")).putString(KEY_STATUS, "Location synced securely.").apply()
          updateNotification("Last location synced ${SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date())}")
        }
        responseCode == 401 -> {
          authenticationExpired = true
          preferences.edit().putString(KEY_STATUS, "Session needs renewal. Open SmritiCare to resume location sync.").apply()
          break
        }
        responseCode == 403 -> {
          disableFromRevokedConsent()
          return
        }
        responseCode != null && responseCode in 400..499 -> removeRecord(record.optString("id"))
        else -> {
          preferences.edit().putString(KEY_STATUS, "${pendingCount(preferences)} location record(s) are waiting for a network connection.").apply()
          break
        }
      }
    }
    if (authenticationExpired) {
      handler.post { if (isEnabled()) stopSelf() }
    }
  }

  private fun uploadRecord(baseUrl: String, token: String, source: JSONObject): Int {
    val record = JSONObject(source.toString()).put("userId", getPreferences().getString(KEY_USER_ID, ""))
    val connection = (URL("$baseUrl/api/caregiver-ecosystem/location-history").openConnection() as HttpURLConnection)
    try {
      connection.requestMethod = "POST"
      connection.connectTimeout = 15_000
      connection.readTimeout = 15_000
      connection.doOutput = true
      connection.setRequestProperty("Authorization", "Bearer $token")
      connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
      connection.setRequestProperty("Accept", "application/json")
      connection.outputStream.use { it.write(record.toString().toByteArray(Charsets.UTF_8)) }
      val status = connection.responseCode
      val responseStream = if (status in 200..299) connection.inputStream else connection.errorStream
      responseStream?.use { stream -> stream.readBytes() }
      return status
    } finally { connection.disconnect() }
  }

  private fun removeRecord(id: String) {
    synchronized(queueLock) {
      val records = safeQueue()
      val updated = JSONArray()
      for (index in 0 until records.length()) {
        val record = records.optJSONObject(index) ?: continue
        if (record.optString("id") != id) updated.put(record)
      }
      getPreferences().edit().putString(KEY_PENDING_RECORDS, updated.toString()).apply()
    }
  }

  private fun disableFromRevokedConsent() {
    getPreferences().edit().putBoolean(KEY_ENABLED, false).putBoolean(KEY_RUNNING, false)
      .remove(KEY_TOKEN).remove(KEY_USER_ID).remove(KEY_PENDING_RECORDS)
      .putString(KEY_STATUS, "Patient or server consent is off. Location sharing has stopped.")
      .apply()
    handler.post { stopSelf() }
  }

  private fun disableAndStop(clearQueue: Boolean) {
    val editor = getPreferences().edit().putBoolean(KEY_ENABLED, false).putBoolean(KEY_RUNNING, false)
      .remove(KEY_TOKEN).remove(KEY_USER_ID).putString(KEY_STATUS, "Location sharing is off.")
    if (clearQueue) editor.remove(KEY_PENDING_RECORDS)
    editor.apply()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun hasRequiredPermissions(): Boolean {
    val foregroundLocation = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val backgroundLocation = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
    val notificationsAllowed = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    return foregroundLocation && backgroundLocation && notificationsAllowed
  }

  private fun isEnabled() = getPreferences().getBoolean(KEY_ENABLED, false)
  private fun getPreferences() = getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)

  private fun safeQueue(): JSONArray = try { JSONArray(getPreferences().getString(KEY_PENDING_RECORDS, "[]")) } catch (_: Exception) { JSONArray() }

  private fun containsId(records: JSONArray, id: String): Boolean {
    for (index in 0 until records.length()) if (records.optJSONObject(index)?.optString("id") == id) return true
    return false
  }

  private fun isoTimestamp(time: Long): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date(time))

  private fun updateStatus(status: String, running: Boolean) {
    getPreferences().edit().putBoolean(KEY_RUNNING, running).putString(KEY_STATUS, status).apply()
    if (running && Build.VERSION.SDK_INT >= 24) updateNotification(status)
  }

  private fun updateNotification(text: String) {
    if (Build.VERSION.SDK_INT >= 24 && getPreferences().getBoolean(KEY_RUNNING, false)) {
      (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIFICATION_ID, buildNotification(text))
    }
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(NOTIFICATION_CHANNEL, "Location sharing", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Shows when patient-consented location sharing is active."
      }
      (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
    }
  }

  private fun buildNotification(text: String): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, NOTIFICATION_CHANNEL) else Notification.Builder(this)
    return builder.setSmallIcon(android.R.drawable.ic_menu_mylocation)
      .setContentTitle("SmritiCare location sharing")
      .setContentText(text)
      .setOngoing(true)
      .setCategory(Notification.CATEGORY_SERVICE)
      .build()
  }
}
