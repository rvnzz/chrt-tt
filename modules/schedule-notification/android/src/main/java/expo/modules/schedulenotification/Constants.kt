package expo.modules.schedulenotification

import android.content.Context

internal const val NOTIFICATION_ID = 0x5C4ED
internal const val CHANNEL_ID = "schedule"
internal const val ACTION_SWITCH_DAY = "expo.modules.schedulenotification.SWITCH_DAY"
internal const val EXTRA_DAY = "day"

internal const val KEY_CACHE = "cache"
internal const val KEY_ENABLED = "enabled"
internal const val KEY_DAY = "day"
internal const val KEY_DAYS = "days"

internal fun prefs(context: Context) =
  context.getSharedPreferences("schedule_notification", Context.MODE_PRIVATE)
