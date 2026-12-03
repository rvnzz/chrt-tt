import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { WIDGET_NAME, WIDGET_ACTIONS, buildScheduleWidget, ScheduleWidgetPlaceholder } from './schedule-widget';
import { loadWidgetSnapshot, nowMinutes } from './widget-data';
import { storage } from '@/utils/storage';

const WIDGET_MODE_KEY = 'widget.shownDay'; // 0 = сегодня, 1 = завтра

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const widgetName = props.widgetInfo.widgetName;
  const widgetAction = props.widgetAction;
  const renderWidget = props.renderWidget;

  if (widgetName !== WIDGET_NAME) {
    return;
  }

  if (widgetAction === 'WIDGET_DELETED') {
    return;
  }

  let shownDay: 0 | 1 = 0;
  try {
    shownDay = (storage.get<number>(WIDGET_MODE_KEY, 0) ?? 0) as 0 | 1;
  } catch (error) {
    console.warn('[widget] не удалось прочитать режим дня:', error);
  }

  // Клик по сегментам «Сегодня | Завтра»: ОДНА перерисовка из кеша с новым днём.
  // Никаких плейсхолдеров и лишних рендеров — иначе лончер мигает пустым кадром
  // и пропадает фон виджета.
  if (widgetAction === 'WIDGET_CLICK') {
    const action = props.clickAction;

    if (action === WIDGET_ACTIONS.SHOW_TOMORROW || action === WIDGET_ACTIONS.SHOW_TODAY) {
      const nextDay: 0 | 1 = action === WIDGET_ACTIONS.SHOW_TODAY ? 0 : 1;
      try {
        storage.set(WIDGET_MODE_KEY, nextDay);
        const cached = await loadWidgetSnapshot(true);
        renderWidget(buildScheduleWidget(cached, nextDay, nowMinutes()));
      } catch (error) {
        console.warn('[widget] day switch render failed:', error);
      }
    }
    return;
  }

  const minutes = nowMinutes();

  // 1) ГАРАНТИРОВАННЫЙ первый рендер (синхронный, без ожиданий) —
  //    иначе виджет остаётся прозрачным (WIDGET_ADDED / WIDGET_UPDATE)
  try {
    renderWidget(ScheduleWidgetPlaceholder());
  } catch (error) {
    console.warn('[widget] placeholder render failed:', error);
  }

  // 2) Рендер из кеша (мгновенно, без сети)
  try {
    const cached = await loadWidgetSnapshot(true);
    renderWidget(buildScheduleWidget(cached, shownDay, minutes));
  } catch (error) {
    console.warn('[widget] cache render failed:', error);
  }

  // 3) Свежие данные из сети (WIDGET_ADDED / WIDGET_UPDATE / WIDGET_RESIZED)
  try {
    const fresh = await loadWidgetSnapshot(false);
    renderWidget(buildScheduleWidget(fresh, shownDay, minutes));
  } catch (error) {
    console.warn('[widget] fresh render failed:', error);
  }
}

export default widgetTaskHandler;
