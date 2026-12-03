import { useSyncExternalStore } from 'react';

import { storage } from '@/utils/storage';

/** Выбор подгруппы студента: 1 | 2 | null (обе) */
export type SubgroupFilter = 1 | 2 | null;

const KEY = 'schedule.subgroup';

function parse(value: unknown): SubgroupFilter {
  return value === 1 || value === 2 ? value : null;
}

export function useSubgroup(): [SubgroupFilter, (value: SubgroupFilter) => void] {
  const value = useSyncExternalStore(
    (cb) => storage.subscribe(KEY, cb),
    () => parse(storage.get<unknown>(KEY, null)),
    () => null as SubgroupFilter, // getServerSnapshot (web SSR)
  );

  return [
    value,
    (next) => {
      if (next == null) storage.remove(KEY);
      else storage.set(KEY, next);
    },
  ];
}

/** Для не-React кода (виджет): фильтр подгруппы из хранилища */
export function readSubgroupFilter(): SubgroupFilter {
  try {
    return parse(storage.get<unknown>(KEY, null));
  } catch {
    return null;
  }
}
