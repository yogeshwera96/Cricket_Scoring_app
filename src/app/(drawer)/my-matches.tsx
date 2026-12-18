import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MatchCard } from '@/components/MatchCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { dashboardService, MatchWithTeams } from '@/services/dashboardService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { MatchStatus } from '@/types/database';
import { Radii, Spacing, Typography } from '@/theme/tokens';

type FilterTab = 'all' | MatchStatus;

const FILTERS: { label: string; value: FilterTab }[] = [
  { label: 'All', value: 'all' },
  { label: 'Live', value: 'live' },
  { label: 'Upcoming', value: 'upcoming' },
  { label: 'Completed', value: 'completed' },
  { label: 'Abandoned', value: 'abandoned' },
];

export default function MyMatchesScreen() {
  const colors = useThemeColors();
  const { user } = useAuthStore();
  const [matches, setMatches] = useState<MatchWithTeams[]>([]);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadMatches = useCallback(async () => {
    if (!user) return;
    try {
      const data = await dashboardService.getUserMatches(user.id);
      setMatches(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const filteredMatches =
    filter === 'all' ? matches : matches.filter((m) => m.status === filter);

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTERS}
          keyExtractor={(item) => item.value}
          contentContainerStyle={styles.filterList}
          renderItem={({ item }) => {
            const active = item.value === filter;
            return (
              <Pressable
                onPress={() => setFilter(item.value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          }}
        />
        <Button
          title="New Match"
          onPress={() => router.push('/(drawer)/start-match')}
          style={styles.newBtn}
          leftIcon={<Ionicons name="add" size={18} color="#FFFFFF" />}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredMatches}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadMatches();
              }}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <MatchCard
              match={item}
              onPress={() => router.push({ pathname: '/match/[id]', params: { id: item.id } })}
            />
          )}
          ListEmptyComponent={
            <Card>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No Matches Found</Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                No matches match the "{filter}" filter. Create a fixture or start a new match!
              </Text>
            </Card>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  filterList: { gap: Spacing.xs, paddingRight: Spacing.sm },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.full,
    borderWidth: 1,
  },
  filterText: { ...Typography.caption, fontWeight: '700' },
  newBtn: { height: 36, paddingHorizontal: Spacing.md },
  listContent: { padding: Spacing.lg, paddingTop: Spacing.sm },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyTitle: { ...Typography.subtitle, marginBottom: 4 },
  emptyBody: { ...Typography.body },
});
