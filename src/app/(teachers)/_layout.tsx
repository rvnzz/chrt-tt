import { Stack } from 'expo-router/stack';

import { SettingsHeaderButton } from '@/components/settings-header-button';

/** На Android таба «Настройки» нет — шестерёнка в шапке каждого экрана стека */
const headerOptions =
  process.env.EXPO_OS === 'android'
    ? { headerRight: () => <SettingsHeaderButton /> }
    : {};

export const unstable_settings = {
  // Первая вкладка приложения — «Расписание» (маршрут "/"),
  // этой группе задаём явный якорь, чтобы / и /teacher(ы) не конфликтовали
  anchor: 'teachers',
};

export default function TeachersStack() {
  return (
    <Stack screenOptions={headerOptions}>
      <Stack.Screen name="teachers" options={{ title: 'Преподаватели' }} />
      <Stack.Screen name="t/[id]" options={{ title: 'Пары' }} />
    </Stack>
  );
}
