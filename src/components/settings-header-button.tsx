import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { SettingsIcon } from '@/components/settings-icon';

/** Шестерёнка в шапке стека. На Android таба «Настройки» нет — доступ через неё. */
export function SettingsHeaderButton() {
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push('/settings-modal')}
      hitSlop={10}
      style={({ pressed }) => pressed && styles.pressed}>
      <SettingsIcon />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.6,
  },
});
