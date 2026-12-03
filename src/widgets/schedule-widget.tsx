"use no memo";
// ^ Обязательно: react-native-android-widget строит дерево виджета, вызывая
// компоненты как обычные функции, а React Compiler (experiments.reactCompiler)
// превращает их в мемоизированные с хуками — такой вызов кидает Invalid hook
// call, и виджет рендерится прозрачным. Директива отключает компилятор
// для этого файла. Подробности: https://github.com/sAleksovski/react-native-android-widget/issues/65

import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { dayNumber, weekdayShort } from '@/utils/date';

export const WIDGET_NAME = 'Schedule';

type FlexWidgetRepresentation = import('react-native-android-widget').WidgetRepresentation;
type Hex = `#${string}`;

export type WidgetPair = {
  /** Номер пары */
  n: number;
  start: string;
  end: string;
  subject: string;
  /** Готовая мета-строка: преподаватель (студент) / группа (преподаватель), с подгруппой */
  meta: string;
  room: string;
  subgroup: number | null;
  isSplit: boolean;
};

export type WidgetDay = {
  date: string;
  published: boolean;
  pairs: WidgetPair[];
};

export type WidgetSnapshot = {
  /** Идентификатор профиля: `g:<id>` (группа) или `t:<id>` (преподаватель); '' — профиль не выбран */
  profileKey: string;
  role: 'student' | 'teacher';
  title: string;
  /** Всегда два дня: [0] — «сегодня» (после воскресенья — следующий рабочий), [1] — следующий за ним */
  days: WidgetDay[];
  fetchedAt: number;
};

/** Кликабельные действия виджета (обрабатываются в widgetTaskHandler, WIDGET_CLICK) */
export const WIDGET_ACTIONS = {
  SHOW_TOMORROW: 'SHOW_TOMORROW',
  SHOW_TODAY: 'SHOW_TODAY',
} as const;

const COLORS: Record<string, Hex> = {
  bg: '#101215',
  card: '#1A1D22',
  cardCurrent: '#1D2C49',
  cardBorderCurrent: '#3E6FB8',
  accent: '#7FB2F2',
  accentBright: '#8FC0FF',
  time: '#8FD6A0',
  subject: '#E9EBEE',
  subjectDim: '#7B828B',
  meta: '#8A929B',
  dim: '#6B7280',
  past: '#5B6470',
  segBg: '#17191D',
  segActiveBg: '#25324A',
  segActiveText: '#8AB8F8',
};

const MONTHS_SHORT = ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'];

/** Дата для шапки: «СР · 3 ДЕК» */
export function widgetDateLabel(date: string): string {
  const month = Number(date.slice(5, 7));
  return `${weekdayShort(date)} · ${dayNumber(date)} ${MONTHS_SHORT[month - 1] ?? ''}`;
}

type PairState = 'past' | 'current' | 'plain';

function parseTimeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Строит дерево виджета.
 * shownDay: 0 — «Сегодня», 1 — «Завтра» (клик по сегментам шапки).
 * nowMinutes — «минуты с полуночи» для подсветки текущей пары (только для дня 0).
 */
export function buildScheduleWidget(
  snapshot: WidgetSnapshot,
  shownDay: 0 | 1 = 0,
  nowMinutes: number | null = null,
): FlexWidgetRepresentation {
  const day = snapshot.days[shownDay] ?? null;
  const dateText = day ? widgetDateLabel(day.date) : '';
  const isToday = shownDay === 0 && day?.date === todayISOStr();

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: COLORS.bg,
        borderRadius: 18,
        padding: 10,
        flexDirection: 'column',
      }}>
      {/* Шапка: сегментный переключатель «Сегодня | Завтра» + дата */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: 'match_parent',
          marginBottom: 7,
        }}>
        <FlexWidget
          style={{
            flexDirection: 'row',
            backgroundColor: COLORS.segBg,
            borderRadius: 9,
            paddingVertical: 2,
            paddingHorizontal: 2,
          }}>
          <DayPill label="Сегодня" active={shownDay === 0} action={WIDGET_ACTIONS.SHOW_TODAY} />
          <DayPill label="Завтра" active={shownDay === 1} action={WIDGET_ACTIONS.SHOW_TOMORROW} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1 }} />
        <TextWidget
          text={dateText}
          style={{ fontSize: 9, fontWeight: '700', color: COLORS.dim }}
        />
      </FlexWidget>

      {/* Список пар / пустые состояния */}
      {day && day.pairs.length > 0 ? (
        <DayPairs day={day} isToday={isToday} nowMinutes={nowMinutes} />
      ) : (
        <FlexWidget
          style={{
            flex: 1,
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <TextWidget
            text={emptyMessage(snapshot, day)}
            style={{ fontSize: 11, color: COLORS.dim }}
          />
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

/** todayISO локально, без импорта цикла (schedule-widget не тянет api) */
function todayISOStr(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function emptyMessage(snapshot: WidgetSnapshot, day: WidgetDay | null): string {
  if (!snapshot.profileKey) {
    return 'Откройте приложение и выберите группу или преподавателя';
  }
  if (!day) {
    return 'Нет данных';
  }
  return day.published === false ? 'Не опубликовано' : 'Занятий нет';
}

/** Карточки пар (до 5) + счётчик скрытых */
function DayPairs({
  day,
  isToday,
  nowMinutes,
}: {
  day: WidgetDay;
  isToday: boolean;
  nowMinutes: number | null;
}) {
  const visible = day.pairs.slice(0, 5);
  const extra = day.pairs.length - visible.length;

  return (
    <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
      {visible.map((pair, index) => (
        <PairCard
          key={`${pair.n}-${pair.subgroup ?? 0}-${index}`}
          pair={pair}
          state={
            !isToday || nowMinutes == null
              ? 'plain'
              : pairState(pair, nowMinutes)
          }
        />
      ))}
      {extra > 0 ? (
        <TextWidget
          text={`+${extra} ${extra === 1 ? 'пара' : 'пары'} ещё`}
          style={{ fontSize: 9, color: COLORS.dim, marginTop: 1 }}
        />
      ) : null}
    </FlexWidget>
  );
}

function pairState(pair: WidgetPair, nowMinutes: number): PairState {
  const start = parseTimeToMinutes(pair.start);
  const end = parseTimeToMinutes(pair.end);
  if (start == null || end == null) return 'plain';
  if (nowMinutes >= start && nowMinutes < end) return 'current';
  if (nowMinutes >= end) return 'past';
  return 'plain';
}

/** Сегмент переключателя дня */
function DayPill({
  label,
  active,
  action,
}: {
  label: string;
  active: boolean;
  action: string;
}) {
  return (
    <FlexWidget
      clickAction={action}
      style={{
        backgroundColor: active ? COLORS.segActiveBg : '#00000000',
        borderRadius: 7,
        paddingHorizontal: 11,
        paddingVertical: 3,
      }}>
      <TextWidget
        text={label}
        style={{
          fontSize: 11,
          fontWeight: active ? '700' : '500',
          color: active ? COLORS.segActiveText : COLORS.dim,
        }}
      />
    </FlexWidget>
  );
}

/** Карточка пары: № · время · предмет (сжимается) · кабинет (справа, всегда виден) */
function PairCard({ pair, state }: { pair: WidgetPair; state: PairState }) {
  const current = state === 'current';
  const ended = state === 'past';
  const timeText = pair.start && pair.end ? `${pair.start}–${pair.end}` : `№${pair.n}`;

  return (
    <FlexWidget
      style={{
        flexDirection: 'column',
        width: 'match_parent',
        backgroundColor: current ? COLORS.cardCurrent : COLORS.card,
        borderWidth: current ? 1 : 0,
        borderColor: current ? COLORS.cardBorderCurrent : '#00000000',
        borderRadius: 12,
        paddingHorizontal: 9,
        paddingVertical: 3,
        marginBottom: 4,
      }}>
      {/* Строка 1: № · время · предмет · кабинет */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: 'match_parent',
        }}>
        <TextWidget
          text={String(pair.n)}
          style={{
            width: 18,
            fontSize: 11,
            fontWeight: '700',
            color: current
              ? COLORS.accentBright
              : ended
                ? COLORS.past
                : COLORS.accent,
          }}
        />
        <TextWidget
          text={timeText}
          style={{
            width: 76,
            fontSize: 10,
            fontWeight: current ? '700' : '400',
            color: current
              ? COLORS.accentBright
              : ended
                ? COLORS.past
                : COLORS.time,
          }}
        />
        {/* Предмет занимает всё оставшееся место и сжимается многоточием */}
        <FlexWidget style={{ flex: 1, flexDirection: 'row' }}>
          <TextWidget
            text={pair.subject}
            style={{
              width: 'match_parent',
              fontSize: 11,
              fontWeight: '500',
              color: ended ? COLORS.subjectDim : COLORS.subject,
            }}
            truncate="END"
            maxLines={1}
          />
        </FlexWidget>
        {/* Кабинет справа, отдельным элементом — никогда не слипается с предметом */}
        <TextWidget
          text={pair.room}
          style={{
            fontSize: 10,
            fontWeight: '700',
            color: ended ? COLORS.past : COLORS.time,
            marginLeft: 6,
          }}
          maxLines={1}
        />
      </FlexWidget>

      {/* Строка 2: преподаватель / группа (выровнена под предмет) */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          width: 'match_parent',
          alignItems: 'center',
          marginTop: 1,
        }}>
        <FlexWidget style={{ width: 94 }} />
        <FlexWidget style={{ flex: 1, flexDirection: 'row' }}>
          <TextWidget
            text={pair.meta}
            style={{
              width: 'match_parent',
              fontSize: 9,
              color: ended ? COLORS.past : COLORS.meta,
            }}
            truncate="END"
            maxLines={1}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

/** Пустой виджет-заполнитель (пока данные не загрузились) — синхронный первый рендер */
export function ScheduleWidgetPlaceholder(): FlexWidgetRepresentation {
  return buildScheduleWidget(
    { profileKey: '', role: 'student', title: '', days: [], fetchedAt: 0 },
    0,
  );
}
