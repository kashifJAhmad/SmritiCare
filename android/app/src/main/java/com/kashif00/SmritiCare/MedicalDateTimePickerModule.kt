package com.kashif00.SmritiCare

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.text.format.DateFormat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.Locale

class MedicalDateTimePickerModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "MedicalDateTimePicker"

  @ReactMethod
  fun pickDate(year: Int, month: Int, day: Int, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("DATE_PICKER_UNAVAILABLE", "The Android date picker is unavailable right now.")
      return
    }
    try {
      DatePickerDialog(activity, { _, selectedYear, selectedMonth, selectedDay ->
        promise.resolve(String.format(Locale.US, "%04d-%02d-%02d", selectedYear, selectedMonth + 1, selectedDay))
      }, year.coerceIn(1900, 2100), (month - 1).coerceIn(0, 11), day.coerceIn(1, 31)).apply {
        setOnCancelListener { promise.resolve(null) }
        show()
      }
    } catch (error: Exception) {
      promise.reject("DATE_PICKER_FAILED", "Could not open the Android date picker.", error)
    }
  }

  @ReactMethod
  fun pickTime(hour: Int, minute: Int, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("TIME_PICKER_UNAVAILABLE", "The Android time picker is unavailable right now.")
      return
    }
    try {
      TimePickerDialog(activity, { _, selectedHour, selectedMinute ->
        promise.resolve(String.format(Locale.US, "%02d:%02d", selectedHour, selectedMinute))
      }, hour.coerceIn(0, 23), minute.coerceIn(0, 59), DateFormat.is24HourFormat(activity)).apply {
        setOnCancelListener { promise.resolve(null) }
        show()
      }
    } catch (error: Exception) {
      promise.reject("TIME_PICKER_FAILED", "Could not open the Android time picker.", error)
    }
  }
}
