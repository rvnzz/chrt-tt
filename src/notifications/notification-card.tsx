/**
 * Скрытый компонент: по запросу рендерит карточку расписания (в стиле виджета)
 * вне экрана и снимает её в PNG (react-native-view-shot) для BigPicture
 * в постоянном уведомлении. Монтируется в корневом layout (Android).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { scheduleCardStore } from '@/notifications/notification-image';
import type { WidgetDay, WidgetSnapshot } from '@/widgets/schedule-widget';
import { formatDate, todayISO } from '@/utils/date';

/** Все размеры — в утроенном масштабе: снимок ~1080px шириной, в уведомлении не мылится */
const PALETTE = {
  bg: '#101215',
  card: '#1A1D22',
  cardCurrent: '#1D2C49',
  accent: '#7FB2F2',
  time: '#8FD6A0',
  subject: '#E9EBEE',
  meta: '#8A929B',
  dim: '#6B7280',
  past: '#5B6470',
  cardBorderCurrent: '#3E6FB8',
};

const DAY_LABELS = ['Сегодня', 'Завтра', 'Вчера'];

function parseTimeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function ScheduleNotificationCapture() {
  const request = useSyncExternalStore(scheduleCardStore.subscribe, scheduleCardStore.get);
  const viewRef = useRef<View>(null);

  const requestSeq = request?.seq;

  useEffect(() => {
    if (!request || requestSeq == null) return;

    let cancelled = false;

    void (async () => {
      // Даём layout'у отрисоваться до съёмки
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      if (cancelled) return;

      try {
        const path = await captureRef(viewRef, {
          format: 'png',
          quality: 1,
          result: 'tmpfile',
          // Ресайз до половины: сырой битмап должен пролезть в Binder
          // (~540×700×4 ≈ 1.5 МБ вместо ~6 МБ; MIUI/HyperOS режут крупные blob'ы)
          width: 540,
        });
        scheduleCardStore.complete(path);
      } catch (error) {
        console.warn('[notify] не удалось снять карточку:', error);
        scheduleCardStore.complete(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [request, requestSeq]);

  if (!request) return null;

  return (
    <View
      ref={viewRef}
      collapsable={false}
      style={styles.offscreen}
    >
      <ScheduleCard snapshot={request.snapshot} dayIndex={request.dayIndex} />
    </View>
  );
}

function ScheduleCard({
  snapshot,
  dayIndex,
}: {
  snapshot: WidgetSnapshot;
  dayIndex: number;
}) {
  const day = snapshot.days[dayIndex];
  const isToday = dayIndex === 0 && day?.date === todayISO();

  let nowMinutes: number | null = null;
  if (isToday) {
    const now = new Date();
    nowMinutes = now.getHours() * 60 + now.getMinutes();
  }

  return (
    <View style={[styles.card, { width: 1080 }]}>
      {/* Шапка */}
      <View style={styles.header}>
        <Text style={styles.headerLabel}>{day ? DAY_LABELS[dayIndex] : 'Нет данных'}</Text>
        <Text style={styles.headerDate}>{day ? formatDate(day.date) : ''}</Text>
      </View>

      {day && day.pairs.length > 0 ? (
        <View>
          {day.pairs.slice(0, 5).map((pair, index) => {
            const start = parseTimeToMinutes(pair.start);
            const end = parseTimeToMinutes(pair.end);
            const isCurrent =
              isToday &&
              nowMinutes != null &&
              start != null &&
              end != null &&
              nowMinutes >= start &&
              nowMinutes < end;
            const isPast =
              isToday && end != null && nowMinutes != null && nowMinutes >= end;

            return (
              <PairRow
                key={`${pair.n}-${pair.subgroup ?? 0}-${index}`}
                pair={pair}
                isCurrent={isCurrent}
                isPast={isPast}
              />
            );
          })}
          {day.pairs.length > 5 && (
            <Text style={styles.more}>+{day.pairs.length - 5} пар ещё</Text>
          )}
        </View>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            {day?.published === false ? 'Не опубликовано' : 'Занятий нет'}
          </Text>
        </View>
      )}
    </View>
  );
}

function PairRow({
  pair,
  isCurrent,
  isPast,
}: {
  pair: WidgetDay['pairs'][number];
  isCurrent: boolean;
  isPast: boolean;
}) {
  return (
    <View
      style={[
        styles.pairCard,
        isCurrent && styles.pairCardCurrent,
      ]}>
      <View style={styles.pairRow}>
        <Text
          style={[
            styles.number,
            isCurrent && styles.accentBright,
            isPast && styles.pastText,
          ]}>
          {pair.n}
        </Text>
        <Text
          style={[
            styles.time,
            isCurrent && styles.accentBright,
            isPast && styles.pastText,
          ]}>
          {pair.start && pair.end ? `${pair.start}–${pair.end}` : `№${pair.n}`}
        </Text>
        <View style={styles.subjectWrap}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.subject, isPast && styles.pastText]}>
            {pair.subject}
          </Text>
        </View>
        <Text numberOfLines={1} style={[styles.room, isPast && styles.pastText]}>
          {pair.room}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[styles.meta, isPast && styles.pastText]}>
        {pair.meta}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: {
    position: 'absolute',
    top: 0,
    left: -20000,
    width: 1080,
  },
  card: {
    backgroundColor: PALETTE.bg,
    borderRadius: 54,
    padding: 30,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    paddingHorizontal: 6,
  },
  headerLabel: {
    fontSize: 42,
    fontWeight: '700',
    color: PALETTE.accent,
  },
  headerDate: {
    fontSize: 30,
    fontWeight: '600',
    color: PALETTE.dim,
  },
  pairCard: {
    backgroundColor: PALETTE.card,
    borderRadius: 36,
    borderWidth: 3,
    borderColor: 'transparent',
    paddingHorizontal: 27,
    paddingVertical: 12,
    marginBottom: 12,
  },
  pairCardCurrent: {
    backgroundColor: PALETTE.cardCurrent,
    borderColor: PALETTE.cardBorderCurrent,
  },
  pairRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  number: {
    width: 54,
    fontSize: 33,
    fontWeight: '700',
    color: PALETTE.accent,
  },
  time: {
    width: 228,
    fontSize: 30,
    color: PALETTE.time,
  },
  subjectWrap: {
    flex: 1,
  },
  subject: {
    fontSize: 33,
    fontWeight: '500',
    color: PALETTE.subject,
  },
  room: {
    fontSize: 30,
    fontWeight: '700',
    color: PALETTE.time,
    marginLeft: 18,
  },
  meta: {
    fontSize: 27,
    color: PALETTE.meta,
    marginLeft: 282,
    marginTop: 3,
  },
  more: {
    fontSize: 27,
    color: PALETTE.dim,
    marginTop: 3,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 33,
    color: PALETTE.dim,
  },
  accentBright: {
    color: '#8FC0FF',
    fontWeight: '700',
  },
  pastText: {
    color: PALETTE.past,
  },
});
