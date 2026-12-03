package expo.modules.schedulenotification

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject

/**
 * Кнопки «Сегодня | Завтра | Вчера» в уведомлении + восстановление сервиса
 * после перезагрузки телефона и обновления пакета. Работает полностью нативно,
 * без участия JS-рантайма: контент лежит в SharedPreferences.
 */
class ScheduleNotificationActionsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      ACTION_SWITCH_DAY -> {
        val day = intent.getIntExtra(EXTRA_DAY, 0)
        if (day != readState(context).day) {
          prefs(context).edit().putInt(KEY_DAY, day).apply()
          // Меняем кеш-состояние дня (KEY_DAY в cache JSON тоже, для консистентности)
          updateCachedDay(context, day)
        }
        notifySchedule(context)
      }

      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      -> {
        if (prefs(context).getBoolean(KEY_ENABLED, false)) {
          context.startForegroundService(Intent(context, ScheduleNotificationService::class.java))
        }
      }
    }
  }
}

private fun updateCachedDay(context: Context, day: Int) {
  val raw = prefs(context).getString(KEY_CACHE, null) ?: return
  try {
    val json = JSONObject(raw)
    json.put(KEY_DAY, day)
    prefs(context).edit().putString(KEY_CACHE, json.toString()).apply()
  } catch (e: Exception) {
    // Кеш не критичен: день уже обновлён в отдельном ключе
  }
}
