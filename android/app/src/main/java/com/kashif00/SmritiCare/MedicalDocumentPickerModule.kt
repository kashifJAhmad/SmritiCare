package com.kashif00.SmritiCare

import android.app.Activity
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.provider.OpenableColumns
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class MedicalDocumentPickerModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), ActivityEventListener {
  private var pendingPromise: Promise? = null
  private val requestCode = 7407

  init { context.addActivityEventListener(this) }

  override fun getName() = "MedicalDocumentPicker"

  @ReactMethod
  fun pickMedicalDocument(promise: Promise) {
    if (pendingPromise != null) {
      promise.reject("PICKER_BUSY", "A document selection is already in progress.")
      return
    }
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("PICKER_UNAVAILABLE", "The Android document picker is unavailable right now.")
      return
    }
    try {
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "*/*"
        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/pdf", "image/jpeg", "image/png"))
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      pendingPromise = promise
      context.startActivityForResult(intent, requestCode, null)
    } catch (error: Exception) {
      pendingPromise = null
      promise.reject("PICKER_OPEN_FAILED", "The Android document picker could not be opened.", error)
    }
  }

  override fun onActivityResult(activity: Activity, code: Int, resultCode: Int, data: Intent?) {
    if (code != requestCode) return
    val promise = pendingPromise ?: return
    pendingPromise = null
    if (resultCode != Activity.RESULT_OK || data?.data == null) {
      // Cancellation is an ordinary user action and resolves to null.
      promise.resolve(null)
      return
    }
    val uri = data.data!!
    try {
      val name = displayName(uri) ?: "medical-document"
      val mime = context.contentResolver.getType(uri) ?: mimeFromName(name)
      val size = documentSize(uri)
      val result = Arguments.createMap().apply {
        putString("uri", uri.toString())
        putString("name", name)
        putString("type", mime)
        putDouble("size", size.toDouble())
      }
      promise.resolve(result)
    } catch (error: Exception) {
      promise.reject("PICKER_METADATA_FAILED", "Could not read the selected document details.", error)
    }
  }

  override fun onNewIntent(intent: Intent) = Unit

  private fun displayName(uri: Uri): String? {
    var cursor: Cursor? = null
    return try {
      cursor = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
      if (cursor != null && cursor.moveToFirst()) cursor.getString(cursor.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)) else null
    } finally { cursor?.close() }
  }

  private fun documentSize(uri: Uri): Long {
    var cursor: Cursor? = null
    return try {
      cursor = context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)
      if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) cursor.getLong(0) else 0L
    } finally { cursor?.close() }
  }

  private fun mimeFromName(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
    "pdf" -> "application/pdf"
    "jpg", "jpeg" -> "image/jpeg"
    "png" -> "image/png"
    else -> "application/octet-stream"
  }
}
