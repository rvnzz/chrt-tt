import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useState } from 'react';

import { requestPinWidget } from 'react-native-android-widget';

import { PUSH_SUPPORTED, useNotificationSettings, useNotificationStatus } from '@/hooks/use-push';
import type { RegistrationStatus } from '@/hooks/use-push';
import { useOta } from '@/hooks/use-ota';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useSelectedGroup } from '@/hooks/use-selected-group';
import { useSubgroup } from '@/hooks/use-subgroup';
import { useMyTeacher, useUserRole } from '@/hooks/use-user';
import { useTheme } from '@/hooks/use-theme';
import {
  disableScheduleNotification,
  enableScheduleNotification,
  readScheduleNotificationEnabled,
} from '@/notifications/schedule-notification';
import { refreshScheduleWidget } from '@/widgets/widget-refresh';
import { WIDGET_NAME } from '@/widgets/schedule-widget';

export function SettingsView() {
  const router = useRouter();
  const [role, setRole] = useUserRole();
  const [group] = useSelectedGroup();
  const [myTeacher] = useMyTeacher();
  const [notifications, setNotifications] = useNotificationSettings();
  const notificationStatus = useNotificationStatus();
  const ota = useOta();

  /** Смена роли: если для новой роли нет данных — сразу к выбору */
  function pickRole(next: 'student' | 'teacher') {
    if (role === next) return;

    setRole(next);
    if (next === 'student' && !group) router.push('/groups');
    if (next === 'teacher' && !myTeacher) router.push('/pick-teacher');
  }

  const roleSubtitle = (next: 'student' | 'teacher') => {
    if (next === 'student') return group ? `Группа ${group.name}` : 'Группа ещё не выбрана';
    return myTeacher ? myTeacher.name : 'Вы ещё не выбрали себя';
  };

  return (
    <ThemedView style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        contentInsetAdjustmentBehavior="automatic">
        {/* Роль */}
        <View style={styles.section}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            РОЛЬ
          </ThemedText>

          <Row
            emoji="🎓"
            title="Я студент"
            subtitle={roleSubtitle('student')}
            selected={role === 'student'}
            onPress={() => pickRole('student')}
          />
          <Row
            emoji="👩‍🏫"
            title="Я преподаватель"
            subtitle={roleSubtitle('teacher')}
            selected={role === 'teacher'}
            onPress={() => pickRole('teacher')}
          />
        </View>

        {/* Смена данных роли */}
        {role === 'student' ? (
          <>
            <Row
              title="Сменить группу"
              subtitle={group?.name}
              chevron
              onPress={() => router.push('/groups')}
            />
            <SubgroupPicker />
          </>
        ) : (
          <Row
            title="Выбрать себя"
            subtitle={myTeacher?.name}
            chevron
            onPress={() => router.push('/pick-teacher')}
          />
        )}

        {/* Виджет на рабочем столе (Android) — работает для обеих ролей */}
        {process.env.EXPO_OS === 'android' && <AddWidgetRow />}

        {/* Постоянное уведомление с расписанием (Android) */}
        {process.env.EXPO_OS === 'android' && <ScheduleNotificationToggle />}

        {/* Уведомления */}
        <View style={styles.section}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            УВЕДОМЛЕНИЯ
          </ThemedText>

          {!PUSH_SUPPORTED ? (
            <ThemedView type="backgroundElement" style={styles.row}>
              <ThemedText type="small" themeColor="textSecondary">
                Пуши работают в приложении (dev-сборка через EAS). В Expo Go и на web они
                недоступны.
              </ThemedText>
            </ThemedView>
          ) : (
            <>
              <ThemedView
                type={notifications.enabled ? 'backgroundSelected' : 'backgroundElement'}
                style={styles.row}>
                <View style={styles.rowText}>
                  <ThemedText type="default">Уведомления</ThemedText>
                  <ThemedText type="small" themeColor={notificationStatus.state === 'error' ? 'textSecondary' : 'textSecondary'}>
                    {statusText(notificationStatus, notifications.enabled)}
                  </ThemedText>
                </View>
                <Switch
                  value={notifications.enabled}
                  onValueChange={(value) => setNotifications({ ...notifications, enabled: value })}
                />
              </ThemedView>

              {notifications.enabled && (
                <ThemedView type="backgroundElement" style={styles.row}>
                  <View style={styles.rowText}>
                    <ThemedText type="default">Изменения расписания</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      Приходят сразу при изменении пар
                    </ThemedText>
                  </View>
                  <Switch
                    value={notifications.changesEnabled}
                    onValueChange={(value) =>
                      setNotifications({ ...notifications, changesEnabled: value })
                    }
                  />
                </ThemedView>
              )}
            </>
          )}
        </View>

        {/* OTA-обновление JS-кода */}
        {ota.status !== 'unavailable' && (
          <Row
            title={
              ota.status === 'ready'
                ? 'Доступно обновление'
                : ota.status === 'checking' || ota.status === 'downloading'
                  ? 'Проверка обновлений…'
                  : 'Обновить приложение'
            }
            subtitle={
              ota.status === 'ready'
                ? 'Нажмите, чтобы перезапустить с новой версией'
                : undefined
            }
            chevron={ota.status === 'ready'}
            onPress={() => {
              if (ota.status === 'ready') {
                ota.restart();
                return;
              }
              ota.check();
            }}
          />
        )}

        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          Роль можно менять в любой момент — предыдущий выбор сохранится.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

/** Выбор своей подгруппы: фильтр сплит-пар в приложении и виджете (null — обе) */
function SubgroupPicker() {
  const [subgroup, setSubgroup] = useSubgroup();
  const theme = useTheme();

  const options: { label: string; value: 1 | 2 | null }[] = [
    { label: 'Обе', value: null },
    { label: '1', value: 1 },
    { label: '2', value: 2 },
  ];

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
        ПОДГРУППА
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.row}>
        <View style={styles.rowText}>
          <ThemedText type="default">Моя подгруппа</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Показывать пары только своей подгруппы
          </ThemedText>
        </View>
        <View style={styles.segments}>
          {options.map((option) => {
            const active = subgroup === option.value;
            return (
              <Pressable
                key={option.label}
                onPress={() => {
                  if (active) return;
                  setSubgroup(option.value);
                  void refreshScheduleWidget();
                }}
                style={({ pressed }) => [
                  styles.segment,
                  active && { backgroundColor: theme.backgroundSelected },
                  pressed && { opacity: 0.7 },
                ]}>
                <ThemedText
                  type="small"
                  themeColor={active ? 'text' : 'textSecondary'}
                  style={styles.segmentLabel}>
                  {option.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </ThemedView>
    </View>
  );
}

/** Кнопка «добавить виджет»: системный промпт лончера (Android 9+, поддерживаемые лончеры) */
function AddWidgetRow() {
  const [state, setState] = useState<'idle' | 'unsupported'>('idle');

  async function requestPin() {
    try {
      const supported = await requestPinWidget({ widgetName: WIDGET_NAME });
      setState(supported ? 'idle' : 'unsupported');
    } catch {
      setState('unsupported');
    }
  }

  return (
    <Row
      emoji="📌"
      title="Добавить виджет"
      subtitle={
        state === 'unsupported'
          ? 'Ваш лончер не поддерживает быстрое добавление — добавьте виджет через меню рабочего стола'
          : 'Пары на сегодня и завтра на рабочем столе'
      }
      onPress={() => void requestPin()}
    />
  );
}

/** Тумблер постоянного уведомления с расписанием (foreground service) */
function ScheduleNotificationToggle() {
  const theme = useTheme();
  const [state, setState] = useState<'off' | 'on' | 'denied'>(
    readScheduleNotificationEnabled() ? 'on' : 'off',
  );

  async function toggle(value: boolean) {
    if (value) {
      const ok = await enableScheduleNotification();
      setState(ok ? 'on' : 'denied');
      return;
    }
    await disableScheduleNotification();
    setState('off');
  }

  const subtitle =
    state === 'denied'
      ? 'Разрешение на уведомления не выдано'
      : state === 'on'
        ? 'Пары на выбранный день в шторке · кнопки Сегодня · Завтра · Вчера'
        : 'Постоянное уведомление с парами и кнопками смены дня';

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
        УВЕДОМЛЕНИЕ С РАСПИСАНИЕМ
      </ThemedText>
      <ThemedView
        type={state === 'on' ? 'backgroundSelected' : 'backgroundElement'}
        style={styles.row}>
        <View style={styles.rowText}>
          <ThemedText type="default">Показывать расписание</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        </View>
        <Switch
          value={state === 'on'}
          onValueChange={(value) => void toggle(value)}
          thumbColor={state === 'on' ? theme.text : undefined}
        />
      </ThemedView>
    </View>
  );
}

function statusText(status: RegistrationStatus, enabled: boolean): string {
  if (!enabled) return 'Выключено';

  switch (status.state) {
    case 'registering':
      return 'Регистрация…';
    case 'registered':
      return 'Подписаны';
    case 'error':
      return `Ошибка: ${status.message ?? '—'}`;
    default:
      return 'Подключение…';
  }
}

function Row({  emoji,
  title,
  subtitle,
  selected,
  chevron,
  onPress,
}: {
  emoji?: string;
  title: string;
  subtitle?: string;
  selected?: boolean;
  chevron?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView type={selected ? 'backgroundSelected' : 'backgroundElement'} style={styles.row}>
        {emoji && <ThemedText type="title" style={styles.rowEmoji}>{emoji}</ThemedText>}
        <View style={styles.rowText}>
          <ThemedText type="default">{title}</ThemedText>
          {subtitle && (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {subtitle}
            </ThemedText>
          )}
        </View>
        {selected ? (
          <ThemedText type="smallBold" themeColor="textSecondary">
            выбрано
          </ThemedText>
        ) : (
          chevron && (
            <ThemedText type="smallBold" style={{ color: theme.textSecondary }}>
              ›
            </ThemedText>
          )
        )}
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    marginLeft: Spacing.two,
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  rowEmoji: {
    fontSize: 32,
    lineHeight: 36,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  segments: {
    flexDirection: 'row',
    gap: 4,
  },
  segment: {
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  segmentLabel: {
    fontVariant: ['tabular-nums'],
  },
  hint: {
    marginHorizontal: Spacing.two,
  },
  pressed: {
    opacity: 0.6,
  },
});
