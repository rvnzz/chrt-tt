import { Link } from 'expo-router';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useState } from 'react';

import { collectGroups } from '@/api/derive';
import { BUILDING_SHORT } from '@/components/schedule/group-picker-list';
import { EmptyState, PairSkeleton } from '@/components/schedule/states';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWeek } from '@/hooks/use-week';
import { todayISO } from '@/utils/date';
import { HeadTitle } from '@/components/head-title';

type GroupOption = ReturnType<typeof collectGroups>[number];

/** Таб «Группы»: список всех групп — как табы «Преподаватели» и «Кабинеты». */
export default function GroupsTabScreen() {
  const theme = useTheme();
  const week = useWeek(todayISO());
  const [query, setQuery] = useState('');

  const groups = week.data ? collectGroups(week.data) : [];
  const filtered = groups.filter((group) => group.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <ThemedView style={styles.flex}>
      <HeadTitle title={ 'Группы — Расписание ЧРТ' } />
      <FlatList
        data={filtered}
        keyExtractor={(group) => String(group.id)}
        contentContainerStyle={[styles.listContent, styles.contentWidth]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск группы…"
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="characters"
            style={[styles.search, { backgroundColor: theme.backgroundElement, color: theme.text }]}
          />
        }
        ListEmptyComponent={
          week.isLoading ? (
            <View style={styles.list}>
              <PairSkeleton />
              <PairSkeleton />
            </View>
          ) : week.isError ? (
            <EmptyState
              emoji="📡"
              title="Не удалось загрузить список групп"
              actionLabel="Повторить"
              onAction={() => week.refetch()}
            />
          ) : (
            <EmptyState emoji="🔍" title="Ничего не найдено" description="Попробуйте изменить запрос." />
          )
        }
        renderItem={({ item }) => <GroupRow group={item} />}
      />
    </ThemedView>
  );
}

function GroupRow({ group }: { group: GroupOption }) {
  return (
    <Link href={{ pathname: '/g/[id]', params: { id: group.id, name: group.name } }} asChild>
      <Pressable style={({ pressed }) => pressed && styles.pressed}>
        <ThemedView type="backgroundElement" style={styles.row}>
          <ThemedText type="default">
            {group.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {BUILDING_SHORT[group.building_slug] ?? group.building_name} · {group.course_number} курс
          </ThemedText>
        </ThemedView>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  contentWidth: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  listContent: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  list: {
    gap: Spacing.two,
  },
  search: {
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    fontSize: 16,
    marginBottom: Spacing.one,
  },
  row: {
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    gap: 2,
  },
  pressed: {
    opacity: 0.6,
  },
});
