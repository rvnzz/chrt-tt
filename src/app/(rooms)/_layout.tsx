import { Stack } from 'expo-router/stack';

import { SettingsHeaderButton } from '@/components/settings-header-button';

/** На Android таба «Настройки» нет — шестерёнка в шапке каждого экрана стека */
const headerOptions =
  process.env.EXPO_OS === 'android'
    ? { headerRight: () => <SettingsHeaderButton /> }
    : {};

export const unstable_settings = {
  anchor: 'rooms',
};

export default function RoomsStack() {
  return (
    <Stack screenOptions={headerOptions}>
      <Stack.Screen name="rooms" options={{ title: 'Кабинеты' }} />
      <Stack.Screen name="r/[name]" options={{ title: 'Занятость' }} />
    </Stack>
  );
}
