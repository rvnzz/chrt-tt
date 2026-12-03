import { Stack } from 'expo-router/stack';

import { SettingsHeaderButton } from '@/components/settings-header-button';

/** На Android таба «Настройки» нет — шестерёнка в шапке каждого экрана стека */
const headerOptions =
  process.env.EXPO_OS === 'android'
    ? { headerRight: () => <SettingsHeaderButton /> }
    : {};

export default function ScheduleStack() {
  return (
    <Stack screenOptions={headerOptions}>
      <Stack.Screen name="index" options={{ title: 'Расписание' }} />
      <Stack.Screen name="groups" options={{ title: 'Выбор группы' }} />
      <Stack.Screen name="pick-teacher" options={{ title: 'Выберите себя' }} />
      <Stack.Screen
        name="settings-modal"
        options={{
          title: 'Настройки',
          presentation: 'modal',
        }}
      />
    </Stack>
  );
}
