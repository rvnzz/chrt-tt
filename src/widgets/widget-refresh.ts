import { requestWidgetUpdate } from 'react-native-android-widget';

import { WIDGET_NAME, buildScheduleWidget } from './schedule-widget';
import { loadWidgetSnapshot, nowMinutes } from './widget-data';
import { updateScheduleNotification } from '@/notifications/schedule-notification';
import { storage } from '@/utils/storage';

const WIDGET_MODE_KEY = 'widget.shownDay'; // 0 = сегодня, 1 = завтра

/**
 * Обновление виджета из приложения (пока оно живо):
 * тянет свежие данные и рендерит. Вызывается при входе на «Расписание»
 * и после настроек/обновлений расписания.
 */
export async function refreshScheduleWidget(): Promise<void> {
  try {
    const snapshot = await loadWidgetSnapshot(false);

    let mode: 0 | 1 = 0;
    try {
      mode = (storage.get<number>(WIDGET_MODE_KEY, 0) ?? 0) as 0 | 1;
    } catch {
      mode = 0;
    }

    await requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: () => buildScheduleWidget(snapshot, mode, nowMinutes()),
      widgetNotFound: () => undefined, // виджет не добавлен — ок
    });

    // Постоянное уведомление: свежий текст пар, если включено
    void updateScheduleNotification();
  } catch (error) {
    console.warn('[widget] обновление не удалось:', error);
  }
}
