/** Данные виджета: /api/week + /api/bells → снапшот на два дня, для обеих ролей */
import { storage } from '@/utils/storage';
import { fetchBellSchedule, pairTimeMap } from '@/api/bells';
import { fetchAllWeek } from '@/api/schedule';
import { readSubgroupFilter } from '@/hooks/use-subgroup';
import {
  addDaysISO,
  avoidSunday,
  todayISO,
  weekdayIndex,
} from '@/utils/date';
import type { AllWeekData, Assignment, Pair } from '@/api/types';
import type { WidgetDay, WidgetPair, WidgetSnapshot } from './schedule-widget';

const SNAPSHOT_KEY = 'widget.snapshot';

const EMPTY_SNAPSHOT: WidgetSnapshot = {
  profileKey: '',
  role: 'student',
  title: '',
  days: [],
  fetchedAt: 0,
};

type Profile =
  | {
      key: string;
      role: 'student';
      title: string;
      groupId: number;
      buildingSlug: string;
      subgroup: 1 | 2 | null;
    }
  | { key: string; role: 'teacher'; title: string; teacherId: number };

/** Кто смотрит виджет: выбранная группа или «преподаватель — сам себе» */
function readProfile(): Profile | null {
  const role = storage.get<'student' | 'teacher' | null>('user.role', null);

  if (role === 'teacher') {
    const teacher = storage.get<{ id: number; name: string } | null>('user.myTeacher', null);
    if (!teacher) return null;
    return { key: `t:${teacher.id}`, role: 'teacher', teacherId: teacher.id, title: teacher.name };
  }

  const group = storage.get<{
    id: number;
    name: string;
    building_slug: string;
  } | null>('schedule.selectedGroup', null);
  if (!group) return null;

  const subgroup = readSubgroupFilter();
  return {
    key: `g:${group.id}:s${subgroup ?? 0}`, // подгруппа в ключе — смена профиля инвалидирует кеш
    role: 'student',
    groupId: group.id,
    buildingSlug: group.building_slug,
    subgroup,
    title: group.name,
  };
}

/** Двухдневное окно виджета + вчера для уведомления: [сегодня, завтра, вчера] */
function widgetDates(): [string, string, string] {
  const d0 = avoidSunday(todayISO());
  let d1 = addDaysISO(d0, 1);
  if (weekdayIndex(d1) === 6) d1 = addDaysISO(d1, 1);
  // Вчера — буквально предыдущий день (может быть воскресеньем: покажем «Занятий нет»)
  const dPrev = addDaysISO(d0, -1);
  return [d0, d1, dPrev];
}

/** Минуты с полуночи — для подсветки текущей пары */
export function nowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/**
 * Снапшот для виджета. useCache=true — только кеш (мгновенный рендер, клики ‹/›),
 * false — сеть с откатом на кеш.
 */
export async function loadWidgetSnapshot(useCache = false): Promise<WidgetSnapshot> {
  const profile = readProfile();
  if (!profile) return EMPTY_SNAPSHOT;

  const cached = readSnapshot();
  if (useCache && cached && cached.profileKey === profile.key) return cached;

  try {
    const [d0, d1, dPrev] = widgetDates();
    const [week, bells0, bells1, bellsPrev] = await Promise.all([
      fetchAllWeek(d0),
      fetchBellSchedule(d0).catch(() => undefined),
      fetchBellSchedule(d1).catch(() => undefined),
      fetchBellSchedule(dPrev).catch(() => undefined),
    ]);

    const snapshot: WidgetSnapshot = {
      profileKey: profile.key,
      role: profile.role,
      title: profile.title,
      days: [
        buildDay(profile, week, d0, pairTimeMap(bells0)),
        buildDay(profile, week, d1, pairTimeMap(bells1)),
        buildDay(profile, week, dPrev, pairTimeMap(bellsPrev)),
      ],
      fetchedAt: Date.now(),
    };

    storage.set(SNAPSHOT_KEY, snapshot);
    return snapshot;
  } catch {
    // Сеть недоступна — показываем что есть, даже если устарело
    if (cached && cached.profileKey === profile.key) return cached;
    return EMPTY_SNAPSHOT;
  }
}

function readSnapshot(): WidgetSnapshot | null {
  return storage.get<WidgetSnapshot | null>(SNAPSHOT_KEY, null);
}

/** Один день виджета из недельных данных */
function buildDay(
  profile: Profile,
  week: AllWeekData,
  date: string,
  times: Map<number, { start: string; end: string }>,
): WidgetDay {
  const day = week.days.find((d) => d.date === date);
  if (!day) {
    return { date, published: false, pairs: [] };
  }

  const pairTime = (pairNumber: number) => {
    const time = times.get(pairNumber);
    return { start: time?.start ?? '', end: time?.end ?? '' };
  };

  if (profile.role === 'teacher') {
    const assignments: Assignment[] = [];
    let published = false;

    for (const building of day.buildings) {
      const teacher = building.teachers.find((t) => t.id === profile.teacherId);
      if (!teacher) continue;

      published = published || building.is_published;
      for (const assignment of teacher.assignments) {
        assignments.push({ ...assignment, room: assignment.room || building.building.name });
      }
    }

    assignments.sort((a, b) => a.pair_number - b.pair_number);

    return {
      date,
      published: published || assignments.length > 0,
      pairs: assignments.map((a) => ({
        n: a.pair_number,
        ...pairTime(a.pair_number),
        subject: a.subject,
        meta: a.subgroup ? `${a.group_name} · ${a.subgroup} подгр.` : a.group_name,
        room: a.room,
        subgroup: a.subgroup,
        isSplit: false,
      })),
    };
  }

  // Студент: пары своей группы в своём корпусе, с фильтром по подгруппе
  const building = day.buildings.find((b) => b.building.slug === profile.buildingSlug);
  const schedule = building?.group_schedules.find((g) => g.id === profile.groupId);
  const subgroup = profile.subgroup;
  const pairs = (schedule?.pairs ?? [])
    .filter((pair: Pair) => pair.has_content && pair.lessons.length > 0)
    .sort((a, b) => a.number - b.number);

  const items: WidgetPair[] = [];
  for (const pair of pairs) {
    const lessons = pair.lessons.filter((lesson) => lesson.subject.trim().length > 0);
    const time = pairTime(pair.number);
    const fallbackRoom = building?.building.name ?? '';

    // Сплит-пара: показываем уроки своей подгруппы (обе — если подгруппа не выбрана)
    if (pair.is_split) {
      const matching = subgroup == null ? lessons : lessons.filter((l) => l.subgroup === subgroup);
      if (matching.length === 0) continue;

      // Одна подгруппа после фильтра — метка подгруппы не нужна
      const needBadge = subgroup == null && matching.length > 1;
      for (const lesson of matching) {
        items.push({
          n: pair.number,
          start: time.start,
          end: time.end,
          subject: lesson.subject,
          meta: needBadge
            ? subgroupMeta(lesson.subgroup, lesson.teacher)
            : lesson.teacher,
          room: lesson.room || fallbackRoom,
          subgroup: lesson.subgroup,
          isSplit: true,
        });
      }
    } else {
      const lesson = lessons[0];
      if (!lesson) continue;
      items.push({
        n: pair.number,
        start: time.start,
        end: time.end,
        subject: lesson.subject,
        meta: subgroupMeta(lesson.subgroup ?? (pair.is_split ? 1 : null), lesson.teacher),
        room: lesson.room || fallbackRoom,
        subgroup: lesson.subgroup ?? null,
        isSplit: pair.is_split,
      });
    }
  }

  return { date, published: building?.is_published ?? false, pairs: items };
}

function subgroupMeta(subgroup: number | null, teacher: string): string {
  const prefix = subgroup ? `${subgroup} подгр.` : '';
  return [prefix, teacher].filter(Boolean).join(' · ');
}
