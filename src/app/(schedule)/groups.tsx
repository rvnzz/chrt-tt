import {
  GroupOption,
  GroupPickerList,
} from '@/components/schedule/group-picker-list';
import { Stack, useRouter } from 'expo-router';

import { ThemedView } from '@/components/themed-view';
import { useSelectedGroup } from '@/hooks/use-selected-group';
import { HeadTitle } from '@/components/head-title';

/** Выбор своей группы (студент). */
export default function GroupsScreen() {
  const router = useRouter();
  const [group, setGroup] = useSelectedGroup();

  function pick(picked: GroupOption) {
    setGroup(picked);
    router.back();
  }

  return (
    <ThemedView style={{ flex: 1 }}>
      <HeadTitle title={ 'Выбор группы — Расписание ЧРТ' } />
      <Stack.Screen options={{ title: 'Выбор группы' }} />
      <GroupPickerList
        selectedId={group?.id}
        onSelect={pick}
      />
    </ThemedView>
  );
}
