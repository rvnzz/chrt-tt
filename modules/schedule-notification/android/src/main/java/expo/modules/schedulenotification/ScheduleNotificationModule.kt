package expo.modules.schedulenotification

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject

/**
 * Нативный модуль «постоянное уведомление с расписанием»:
 * JS передает контент (пары на 3 дня), нативный слой кеширует его в
 * SharedPreferences и рисует уведомление через RemoteViews.
 * Переключение дня кнопками обрабатывается нативно (без рантайма JS).
 */
class ScheduleNotificationModule : Module() {
  private val context: Context
    get() = appContext.reactContext
      ?: throw CodedException(
        "NO_CONTEXT",
        IllegalStateException("React context is not available"),
      )

  override fun definition() = ModuleDefinition {
    /**
     * Включить/обновить: канал + кеш контента + запуск foreground service.
     * payload: { enabled, day, days: [ { title, dateLabel, published, pairs: [...] } ] }
     */
    Function("update") { payload: Map<String, Any?> ->
      val enabled = payload["enabled"] as? Boolean ?: false
      val day = (payload["day"] as? Number)?.toInt() ?: 0
      val days = payload["days"] as? List<*> ?: emptyList<Any>()

      // TODO(debug): убрать после отладки
      android.util.Log.d(
        "ScheduleNotification",
        "update: enabled=$enabled day=$day days=${days.size} day0=${days.firstOrNull()}",
      )

      createChannel(context)

      val state = JSONObject()
      state.put(KEY_ENABLED, enabled)
      state.put(KEY_DAY, day)
      state.put(KEY_DAYS, toJson(days))
      prefs(context).edit()
        .putString(KEY_CACHE, state.toString())
        .apply()

      if (enabled) {
        context.startForegroundService(Intent(context, ScheduleNotificationService::class.java))
      } else {
        stopAll(context)
      }
    }

    /** Выключить: остановить сервис и снять уведомление */
    Function("disable") {
      prefs(context).edit().putBoolean(KEY_ENABLED, false).apply()
      stopAll(context)
    }
  }

  internal companion object {
    fun createChannel(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Расписание",
        NotificationManager.IMPORTANCE_DEFAULT,
      ).apply {
        description = "Постоянное уведомление с парами на выбранный день"
        enableVibration(false)
        setSound(null, null)
      }
      manager.createNotificationChannel(channel)
    }

    fun stopAll(context: Context) {
      context.stopService(Intent(context, ScheduleNotificationService::class.java))
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.cancel(NOTIFICATION_ID)
    }
  }
}

/** Рекурсивная конвертация Map/List из JS-моста в org.json */
private fun toJson(value: Any?): Any? = when (value) {
  is Map<*, *> -> JSONObject().apply {
    value.forEach { (key, item) -> put(key.toString(), toJson(item)) }
  }
  is List<*> -> JSONArray().apply {
    value.forEach { put(toJson(it)) }
  }
  else -> value
}
