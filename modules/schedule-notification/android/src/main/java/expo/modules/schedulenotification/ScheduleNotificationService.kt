package expo.modules.schedulenotification

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.widget.RemoteViews
import java.util.Calendar
import org.json.JSONArray
import org.json.JSONObject

/** Foreground service, рисующий уведомление с расписанием через RemoteViews */
class ScheduleNotificationService : android.app.Service() {
  override fun onBind(intent: Intent?) = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    ScheduleNotificationModule.createChannel(this)

    val notification = buildNotification(this, readState(this))

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    // START_STICKY: после убийства системой сервис перезапустится и соберёт
    // уведомление заново из кеша в SharedPreferences
    return START_STICKY
  }
}

internal fun plural(count: Int): String = when {
  count == 1 -> "пара"
  count < 5 -> "пары"
  else -> "пар"
}

/** Информация для отрисовки: выбранный день (−1/0/1) и контент трёх дней */
internal class ScheduleState(val day: Int, internal val days: Array<JSONObject>) {
  /**
   * Ключи JSON от JS: "0"=сегодня, "1"=завтра, "2"=вчера.
   * Дни: 0 → "0", 1 → "1", −1 → "2".
   */
  fun contentIndex(day: Int): Int = if (day == -1) 2 else day

  fun dayContent(day: Int): JSONObject = days.getOrNull(contentIndex(day)) ?: JSONObject()
}

internal fun readState(context: Context): ScheduleState {
  val raw = prefs(context).getString(KEY_CACHE, null) ?: return ScheduleState(0, arrayOf())
  return try {
    val json = JSONObject(raw)
    // Дни пишутся как массив (индексы: 0=сегодня, 1=завтра, 2=вчера)
    val daysArray = json.optJSONArray(KEY_DAYS)
    val days = if (daysArray != null) {
      (0 until daysArray.length())
        .mapNotNull { daysArray.optJSONObject(it) }
        .toTypedArray()
    } else {
      // Обратная совместимость со старым форматом-объектом
      val daysJson = json.optJSONObject(KEY_DAYS) ?: JSONObject()
      (0..2).mapNotNull { daysJson.optJSONObject(it.toString()) }.toTypedArray()
    }
    ScheduleState(json.optInt(KEY_DAY, 0), days)
  } catch (e: Exception) {
    ScheduleState(0, arrayOf())
  }
}

internal fun buildNotification(context: Context, state: ScheduleState): Notification {
  val day = state.dayContent(state.day)
  val fallbackTitles = mapOf(-1 to "Вчера", 0 to "Сегодня", 1 to "Завтра")
  val title = if (day.has("title")) day.optString("title") else fallbackTitles[state.day].orEmpty()
  val published = day.optBoolean("published", true)
  val pairs = day.optJSONArray("pairs") ?: JSONArray()
  val nowMinutes = nowMinutes()
  val currentIndex = currentPairIndex(pairs, nowMinutes, isToday = state.day == 0)

  val collapsed = RemoteViews(context.packageName, R.layout.schedule_notification_collapsed)
  val expanded = RemoteViews(context.packageName, R.layout.schedule_notification)

  for (views in listOf(collapsed, expanded)) {
    views.setTextViewText(R.id.schedule_title, title)
    views.setTextViewText(R.id.schedule_date, day.optString("dateLabel", ""))
  }

  expanded.removeAllViews(R.id.schedule_pairs)
  if (!published) {
    expanded.setTextViewText(R.id.schedule_empty, "Расписание не опубликовано")
    expanded.setViewVisibility(R.id.schedule_empty, android.view.View.VISIBLE)
  } else if (pairs.length() == 0) {
    expanded.setTextViewText(R.id.schedule_empty, "Занятий нет")
    expanded.setViewVisibility(R.id.schedule_empty, android.view.View.VISIBLE)
  } else {
    expanded.setViewVisibility(R.id.schedule_empty, android.view.View.GONE)
    val shown = minOf(pairs.length(), 7)
    for (i in 0 until shown) {
      val pair = pairs.optJSONObject(i) ?: continue
      expanded.addView(R.id.schedule_pairs, pairViews(context, pair, i == currentIndex))
    }
    if (pairs.length() > shown) {
      expanded.setTextViewText(R.id.schedule_more, "+${pairs.length() - shown} пар ещё")
      expanded.setViewVisibility(R.id.schedule_more, android.view.View.VISIBLE)
    } else {
      expanded.setViewVisibility(R.id.schedule_more, android.view.View.GONE)
    }
  }

  // Тело (свернуто): текущая пара или количество
  val body = when {
    !published -> "Расписание не опубликовано"
    pairs.length() == 0 -> "Занятий нет"
    currentIndex >= 0 -> {
      val pair = pairs.optJSONObject(currentIndex)
      "Идёт ${pair?.optInt("n", currentIndex + 1)} пара · до ${pair?.optString("end", "")}"
    }
    else -> "${pairs.length()} ${plural(pairs.length())}"
  }
  collapsed.setTextViewText(R.id.schedule_body, body)
  expanded.setTextViewText(R.id.schedule_body, body)

  // Герой свёрнутого вида: идущая пара / следующая / первая пара дня
  val hero = when {
    !published || pairs.length() == 0 -> body
    currentIndex >= 0 -> {
      val pair = pairs.optJSONObject(currentIndex)!!
      "▶ ${pair.optInt("n", currentIndex + 1)}. ${pair.optString("time")} ${pair.optString("subject")}" +
        pair.optString("room").takeIf { it.isNotBlank() }?.let { " · $it" }.orEmpty()
    }
    else -> {
      val next = nextPairIndex(pairs, nowMinutes, isToday = state.day == 0)
        ?: (if (state.day != 0) 0 else -1)
      if (next >= 0) {
        val pair = pairs.optJSONObject(next)!!
        val prefix = if (state.day == 0) "Далее · " else ""
        "${prefix}${pair.optString("start")} ${pair.optString("subject")}" +
          pair.optString("room").takeIf { it.isNotBlank() }?.let { " · $it" }.orEmpty()
      } else {
        "Пары на сегодня закончились"
      }
    }
  }
  collapsed.setTextViewText(R.id.schedule_hero, hero)
  expanded.setTextViewText(R.id.schedule_hero, hero)
  collapsed.setTextColor(
    R.id.schedule_hero,
    if (currentIndex >= 0) Color.parseColor("#8FC0FF") else Color.parseColor("#E9EBEE"),
  )
  expanded.setTextColor(
    R.id.schedule_hero,
    if (currentIndex >= 0) Color.parseColor("#8FC0FF") else Color.parseColor("#E9EBEE"),
  )

  // Кнопки Сегодня | Завтра | Вчера
  for ((viewId, day) in listOf(
    R.id.schedule_btn_today to 0,
    R.id.schedule_btn_tomorrow to 1,
    R.id.schedule_btn_yesterday to -1,
  )) {
    expanded.setOnClickPendingIntent(viewId, switchDayPendingIntent(context, day))
    expanded.setInt(
      viewId,
      "setBackgroundResource",
      if (state.day == day) R.drawable.schedule_notif_chip_active else R.drawable.schedule_notif_chip,
    )
    expanded.setTextColor(
      viewId,
      if (state.day == day) Color.parseColor("#8AB8F8") else Color.parseColor("#6B7280"),
    )
  }

  val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
    Notification.Builder(context, CHANNEL_ID)
  } else {
    @Suppress("DEPRECATION")
    Notification.Builder(context)
  }
  return builder
    .setSmallIcon(context.applicationInfo.icon)
    .setContentIntent(launchAppPendingIntent(context))
    .setCustomContentView(collapsed)
    .setCustomBigContentView(expanded)
    .setOngoing(true)
    .setAutoCancel(false)
    .setColor(Color.parseColor("#208AEF"))
    .setPriority(Notification.PRIORITY_DEFAULT)
    .build()
}

private fun pairViews(context: Context, pair: JSONObject, isCurrent: Boolean): RemoteViews {
  val views = RemoteViews(context.packageName, R.layout.schedule_notification_row)
  views.setTextViewText(R.id.pair_number, pair.optInt("n", 0).toString())
  views.setTextViewText(R.id.pair_time, pair.optString("time", ""))
  views.setTextViewText(R.id.pair_subject, pair.optString("subject", ""))
  views.setTextViewText(R.id.pair_room, pair.optString("room", ""))
  views.setTextViewText(R.id.pair_meta, pair.optString("meta", ""))

  if (isCurrent) {
    views.setInt(R.id.pair_card, "setBackgroundResource", R.drawable.schedule_notif_row_current)
    views.setTextColor(R.id.pair_number, Color.parseColor("#8FC0FF"))
    views.setTextColor(R.id.pair_time, Color.parseColor("#8FC0FF"))
  }
  return views
}

private fun switchDayPendingIntent(context: Context, day: Int): PendingIntent {
  val intent = Intent(context, ScheduleNotificationActionsReceiver::class.java).apply {
    action = ACTION_SWITCH_DAY
    putExtra(EXTRA_DAY, day)
  }
  return PendingIntent.getBroadcast(
    context,
    day + 2, // requestCode различается между кнопками
    intent,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )
}

private fun launchAppPendingIntent(context: Context): PendingIntent {
  val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)
  return PendingIntent.getActivity(
    context,
    0,
    intent,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )
}

internal fun notifySchedule(context: Context) {
  ScheduleNotificationModule.createChannel(context)
  val manager =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
  manager.notify(NOTIFICATION_ID, buildNotification(context, readState(context)))
}

private fun currentPairIndex(pairs: JSONArray, nowMinutes: Int?, isToday: Boolean): Int {
  if (!isToday || nowMinutes == null) return -1
  for (i in 0 until pairs.length()) {
    val pair = pairs.optJSONObject(i) ?: continue
    val time = pair.optString("time", "")
    val parts = time.split("–", "-")
    if (parts.size != 2) continue
    val start = parseTime(parts[0]) ?: continue
    val end = parseTime(parts[1]) ?: continue
    if (nowMinutes in start until end) return i
  }
  return -1
}

/** Первая пара, которая ещё не началась (только для «сегодня») */
private fun nextPairIndex(pairs: JSONArray, nowMinutes: Int?, isToday: Boolean): Int {
  if (!isToday || nowMinutes == null) return -1
  for (i in 0 until pairs.length()) {
    val pair = pairs.optJSONObject(i) ?: continue
    val start = parseTime(pair.optString("time", "").split("–", "-").firstOrNull() ?: "") ?: continue
    if (nowMinutes < start) return i
  }
  return -1
}

private fun parseTime(text: String): Int? {
  val match = Regex("(\\d{1,2}):(\\d{2})").find(text.trim()) ?: return null
  val (hours, minutes) = match.destructured
  return hours.toInt() * 60 + minutes.toInt()
}

private fun nowMinutes(): Int {
  val calendar = Calendar.getInstance()
  return calendar.get(Calendar.HOUR_OF_DAY) * 60 + calendar.get(Calendar.MINUTE)
}
