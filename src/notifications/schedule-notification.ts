/**
 * Постоянное уведомление с расписанием (Android).
 *
 * Нативный слой — local Expo module `modules/schedule-notification`:
 * foreground service с кастомными RemoteViews (стиль виджета: тёмная карточка,
 * подсветка текущей пары, кнопки «Сегодня | Завтра | Вчера»). JS передаёт
 * контент (пары на 3 дня), переключение дня обрабатывается нативно.
 *
 * BigPicture/битмапы не используются — кастомные RemoteViews не проходят
 * через Binder как картинка и не упираются в лимиты прошивок.
 *
 * Требует нативной пересборки.
 */
import { requireNativeModule } from 'expo-modules-core';
import * as Notifications from 'expo-notifications';

import { storage } from '@/utils/storage';
import { loadWidgetSnapshot } from '@/widgets/widget-data';
import { formatDate } from '@/utils/date';
import type { WidgetDay, WidgetSnapshot } from '@/widgets/schedule-widget';

const ENABLED_KEY = 'notifications.scheduleEnabled';
const DAY_KEY = 'notification.shownDay'; // -1 = вчера, 0 = сегодня, 1 = завтра

export type ScheduleNotificationDay = -1 | 0 | 1;

/**
 * Важно: реестр Expo Modules v2 регистрирует локальные модули по имени
 * КЛАССА (дамп globalThis.expo.modules даёт ключ 'ScheduleNotificationModule'),
 * а не по значению Name(...) в ModuleDefinition.
 */
const ScheduleNotificationModule = requireNativeModule('ScheduleNotificationModule') as {
  update(payload: {
    enabled: boolean;
    day: number;
    days: { title: string; dateLabel: string; published: boolean; pairs: NotificationPair[] }[];
  }): Promise<void>;
  disable(): Promise<void>;
};

type NotificationPair = {
  n: number;
  time: string;
  subject: string;
  room: string;
  meta: string;
};

function readDay(): ScheduleNotificationDay {
  try {
    const value = storage.get<number>(DAY_KEY, 0);
    return value === -1 || value === 1 ? (value as ScheduleNotificationDay) : 0;
  } catch {
    return 0;
  }
}

export function readScheduleNotificationEnabled(): boolean {
  try {
    return storage.get<boolean>(ENABLED_KEY, false) === true;
  } catch {
    return false;
  }
}

/** Контент трёх дней (индексы как в снапшоте: 0=сегодня, 1=завтра, 2=вчера) */
function buildPayload(snapshot: WidgetSnapshot, day: ScheduleNotificationDay) {
  const titles: Record<number, string> = { 0: 'Сегодня', 1: 'Завтра', 2: 'Вчера' };

  const days = [0, 1, 2].map((index) => {
    const widgetDay: WidgetDay | undefined = snapshot.days[index];
    return {
      title: widgetDay ? `${titles[index]} · ${formatDate(widgetDay.date)}` : titles[index],
      dateLabel: titles[index],
      published: widgetDay?.published !== false,
      pairs:
        widgetDay?.pairs.slice(0, 10).map((pair) => ({
          n: pair.n,
          time: pair.start && pair.end ? `${pair.start}–${pair.end}` : `№${pair.n}`,
          subject: pair.subject,
          room: pair.room,
          meta: pair.meta,
        })) ?? [],
    };
  });

  return { enabled: true, day, days };
}

/** Показ/обновление уведомления (если включено) */
export async function updateScheduleNotification(): Promise<void> {
  if (!readScheduleNotificationEnabled()) return;

  const snapshot = await loadWidgetSnapshot(true);
  const day = readDay();
  const payload = buildPayload(snapshot, day);

  // TODO(debug): убрать после отладки
  try {
    console.warn(
      '[notify] snapshot:',
      JSON.stringify({
        profileKey: snapshot.profileKey,
        days0: snapshot.days[0]
          ? {
              date: snapshot.days[0].date,
              published: snapshot.days[0].published,
              pairs: snapshot.days[0].pairs.length,
            }
          : null,
        payloadPairs0: payload.days[0]?.pairs.length ?? -1,
        payloadSample: JSON.stringify(payload.days[0]?.pairs[0] ?? null),
      }),
    );
  } catch {}

  try {
    await ScheduleNotificationModule.update(payload);
  } catch (error) {
    console.warn('[notify] не удалось показать уведомление:', error);
  }
}

/** Включить: разрешение + запуск сервиса с контентом. false — если не дали разрешение */
export async function enableScheduleNotification(): Promise<boolean> {
  const permissions = await Notifications.requestPermissionsAsync();
  const granted =
    permissions.granted ||
    permissions.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!granted) {
    return false;
  }

  storage.set(ENABLED_KEY, true);
  const snapshot = await loadWidgetSnapshot(true);
  try {
    await ScheduleNotificationModule.update(buildPayload(snapshot, readDay()));
  } catch (error) {
    console.warn('[notify] не удалось включить уведомление:', error);
    storage.set(ENABLED_KEY, false);
    return false;
  }
  return true;
}

/** Выключить: остановить сервис и снять уведомление */
export async function disableScheduleNotification(): Promise<void> {
  storage.set(ENABLED_KEY, false);
  try {
    await ScheduleNotificationModule.disable();
  } catch (error) {
    console.warn('[notify] не удалось выключить уведомление:', error);
  }
}

/**
 * Восстановление после перезагрузки телефона / смерти процесса:
 * вызывается при открытии приложения — сервис поднимется, если включено.
 * (После перезагрузки сервис также поднимается нативным BOOT_COMPLETED-ресивером.)
 */
export async function restoreScheduleNotification(): Promise<void> {
  if (!readScheduleNotificationEnabled()) return;
  await updateScheduleNotification();
}
