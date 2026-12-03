/** Императивный стор запроса «сними карточку расписания в PNG» */
import type { WidgetSnapshot } from '@/widgets/schedule-widget';

export type ScheduleCardRequest = {
  seq: number;
  /** Индекс дня в snapshot.days: 0=сегодня, 1=завтра, 2=вчера */
  dayIndex: number;
  snapshot: WidgetSnapshot;
};

type Pending = {
  request: ScheduleCardRequest;
  resolve: (path: string | null) => void;
};

let pending: Pending | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export const scheduleCardStore = {
  /** Снимок для useSyncExternalStore */
  get(): ScheduleCardRequest | null {
    return pending?.request ?? null;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /**
   * Просит скрытый компонент отрендерить и снять карточку.
   * Если UI приложения не жив (некому рендерить) — таймаут вернёт null,
   * уведомление уедет в текстовом стиле.
   */
  request(snapshot: WidgetSnapshot, dayIndex: number, timeoutMs = 2500): Promise<string | null> {
    // Если предыдущий запрос ещё не завершён — отдаём ему null
    pending?.resolve(null);

    return new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => finish(null), timeoutMs);

      function finish(path: string | null) {
        clearTimeout(timer);
        resolve(path);
      }

      seq += 1;
      pending = { request: { seq, dayIndex, snapshot }, resolve: finish };
      emit();
    });
  },

  /** Компонент отчитывается результатом съёмки */
  complete(path: string | null): void {
    if (!pending) return;
    const { resolve } = pending;
    pending = null;
    emit();
    resolve(path);
  },
};
