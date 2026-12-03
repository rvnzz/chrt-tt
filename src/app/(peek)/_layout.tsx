import { Stack } from 'expo-router/stack';

import { SettingsHeaderButton } from '@/components/settings-header-button';

/** На Android таба «Настройки» нет — шестерёнка в шапке каждого экрана стека */
const headerOptions =
  process.env.EXPO_OS === 'android'
    ? { headerRight: () => <SettingsHeaderButton /> }
    : {};

export const unstable_settings = {
  anchor: 'peek',
};

export default function PeekStack() {
  return (
    <Stack screenOptions={headerOptions}>
      <Stack.Screen name="peek" options={{ title: 'Группы' }} />
      <Stack.Screen name="g/[id]" options={{ title: 'Пары' }} />
    </Stack>
  );
}
