/**
 * Постоянное уведомление с расписанием (Android, foreground service через notifee).
 *
 * Развёрнутое уведомление: пары на выбранный день в стиле Inbox (каждая пара —
 * строка, текущая помечена «▶») + быстрые действия «Сегодня | Завтра | Вчера».
 * Живёт всегда, пока включено в настройках: не убирается свайпом, не умирает
 * с приложением. После перезагрузки телефона восстанавливается при следующем
 * открытии приложения.
 *
 * BigPicture-карточка не используется: большой битмап не пролезает через Binder
 * на части прошивок (MIUI/HyperOS — "Could not copy bitmap to parcel blob").
 *
 * Требует нативной пересборки (FOREGROUND_SERVICE + specialUse в манифесте —
 * см. plugins/notifee-foreground-service.ts).
 */
import notifee, {
  AndroidImportance,
  AndroidStyle,
  AuthorizationStatus,
  EventType,
} from '@notifee/react-native';

import { storage } from '@/utils/storage';
import { loadWidgetSnapshot } from '@/widgets/widget-data';
import type { WidgetDay, WidgetSnapshot } from '@/widgets/schedule-widget';
import { formatDate, todayISO } from '@/utils/date';

const ENABLED_KEY = 'notifications.scheduleEnabled';
const DAY_KEY = 'notification.shownDay'; // -1 = вчера, 0 = сегодня, 1 = завтра
const CHANNEL_ID = 'schedule';
const NOTIFICATION_ID = 'schedule-notification';

/** Смещения дня для кнопок уведомления */
export type ScheduleNotificationDay = -1 | 0 | 1;

const DAY_LABELS: Record<ScheduleNotificationDay, string> = {
  [-1]: 'Вчера',
  0: 'Сегодня',
  1: 'Завтра',
};

const DAY_ACTIONS: { title: string; id: string; day: ScheduleNotificationDay }[] = [
  { title: 'Сегодня', id: 'day_today', day: 0 },
  { title: 'Завтра', id: 'day_tomorrow', day: 1 },
  { title: 'Вчера', id: 'day_yesterday', day: -1 },
];

function readDay(): ScheduleNotificationDay {
  try {
    const value = storage.get<number>(DAY_KEY, 0);
    return value === -1 || value === 1 ? (value as ScheduleNotificationDay) : 0;
  } catch {
    return 0;
  }
}

function readEnabled(): boolean {
  try {
    return storage.get<boolean>(ENABLED_KEY, false) === true;
  } catch {
    return false;
  }
}

export function readScheduleNotificationEnabled(): boolean {
  return readEnabled();
}

function ensureChannel(): Promise<void> {
  return notifee.createChannel({
    id: CHANNEL_ID,
    name: 'Расписание',
    description: 'Постоянное уведомление с парами на выбранный день',
    importance: AndroidImportance.DEFAULT,
    vibration: false,
    sound: undefined,
  }).then(() => undefined);
}

function timeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** «Минуты с полуночи» — только если показываем сегодня */
function nowMinutesForDay(day: WidgetDay | undefined): number | null {
  if (!day || day.date !== todayISO()) return null;
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function plural(count: number): string {
  if (count === 1) return 'пара';
  if (count < 5) return 'пары';
  return 'пар';
}

function buildNotification(
  snapshot: WidgetSnapshot,
  day: ScheduleNotificationDay,
): Parameters<typeof notifee.displayNotification>[0] {
  const index = day === -1 ? 2 : day;
  const widgetDay = snapshot.days[index];
  const title = widgetDay
    ? `${DAY_LABELS[day]} · ${formatDate(widgetDay.date)}`
    : DAY_LABELS[day];

  const pairs = widgetDay?.pairs ?? [];
  const published = widgetDay?.published !== false;
  const minutes = nowMinutesForDay(widgetDay);

  const current = pairs.find((pair) => {
    const start = timeToMinutes(pair.start);
    const end = timeToMinutes(pair.end);
    return minutes != null && start != null && end != null && minutes >= start && minutes < end;
  });

  const body = !published
    ? 'Расписание не опубликовано'
    : current
      ? `Идёт ${current.n} пара · до ${current.end}`
      : pairs.length > 0
        ? `${pairs.length} ${plural(pairs.length)}`
        : 'Занятий нет';

  // Inbox: каждая пара — строка, текущая помечена ▶
  const lines = !published
    ? ['Расписание не опубликовано']
    : pairs.length === 0
      ? ['Занятий нет']
      : pairs.slice(0, 7).map((pair) => {
          const isCurrent =
            current != null && current.n === pair.n && current.start === pair.start;
          return (
            (isCurrent ? '▶ ' : '') +
            `${pair.n}. ${pair.start || '—'}–${pair.end || '—'} ${pair.subject}` +
            (pair.room ? ` · ${pair.room}` : '')
          );
        });

  return {
    id: NOTIFICATION_ID,
    title,
    body,
    android: {
      channelId: CHANNEL_ID,
      ongoing: true,
      asForegroundService: true,
      color: '#208AEF',
      actions: DAY_ACTIONS.map((action) => ({
        title: action.title,
        pressAction: { id: action.id },
      })),
      style: {
        type: AndroidStyle.INBOX,
        title: published && pairs.length > 0 ? `${pairs.length} ${plural(pairs.length)}` : undefined,
        lines,
      },
    },
  };
}

/** Показ/обновление уведомления (тот же id → сервис не перезапускается) */
export async function updateScheduleNotification(): Promise<void> {
  if (!readEnabled()) return;

  const snapshot = await loadWidgetSnapshot(true);
  const day = readDay();

  try {
    await notifee.displayNotification(buildNotification(snapshot, day));
  } catch (error) {
    console.warn('[notify] не удалось показать уведомление:', error);
  }
}

/** Включить: разрешение + канал + запуск FGS. false — если разрешение не дали */
export async function enableScheduleNotification(): Promise<boolean> {
  const settings = await notifee.requestPermission();
  const granted =
    settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
    settings.authorizationStatus === AuthorizationStatus.PROVISIONAL;
  if (!granted) {
    return false;
  }

  await ensureChannel();
  storage.set(ENABLED_KEY, true);
  await updateScheduleNotification();
  return true;
}

/** Выключить: остановить сервис и снять уведомление */
export async function disableScheduleNotification(): Promise<void> {
  storage.set(ENABLED_KEY, false);
  try {
    await notifee.stopForegroundService();
    await notifee.cancelNotification(NOTIFICATION_ID);
  } catch (error) {
    console.warn('[notify] не удалось остановить сервис:', error);
  }
}

/**
 * Восстановление после перезагрузки телефона / смерти процесса:
 * вызывается при открытии приложения — если включено, сервис поднимется заново.
 */
export async function restoreScheduleNotification(): Promise<void> {
  if (!readEnabled()) return;
  await ensureChannel();
  await updateScheduleNotification();
}

let eventHandlersRegistered = false;

async function handleEvent({
  type,
  detail,
}: {
  type: EventType;
  detail: { pressAction?: { id?: string } };
}) {
  if (type !== EventType.ACTION_PRESS) return;

  const action = DAY_ACTIONS.find((a) => a.id === detail.pressAction?.id);
  if (!action) return;

  try {
    storage.set(DAY_KEY, action.day);
    await updateScheduleNotification();
  } catch (error) {
    console.warn('[notify] не удалось переключить день:', error);
  }
}

/**
 * Регистрация foreground-service раннера. Вызывается в index.js как можно раньше
 * (до expo-router/entry) — при повторном displayNotification сервис обновляется,
 * а не перезапускается.
 */
export function registerScheduleNotificationService(): void {
  notifee.registerForegroundService((notification) => {
    if (!eventHandlersRegistered) {
      eventHandlersRegistered = true;
      void notifee.onForegroundEvent(handleEvent);
    }
    void notification;
    // Живёт, пока не вызовут stopForegroundService (отключение в настройках)
    return new Promise(() => {});
  });

  // Действия из уведомления, когда приложение свёрнуто: notifee доставит
  // событие в background-обработчик (headless JS)
  void notifee.onBackgroundEvent(async ({ type, detail }) => {
    await handleEvent({ type, detail: detail as { pressAction?: { id?: string } } });
  });
}
