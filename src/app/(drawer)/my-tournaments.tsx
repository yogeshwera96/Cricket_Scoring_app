import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { tournamentService } from '@/services/tournamentService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Tournament } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

export default function MyTournamentsScreen() {
  const colors = useThemeColors();
  const { user } = useAuthStore();
  const [list, setList] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTournaments = useCallback(async () => {
    if (!user) return;
    try {
      const data = await tournamentService.getUserTournaments(user.id);
      setList(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments]);

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadTournaments();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <Button
          title="Create Tournament"
          onPress={() => router.push('/(drawer)/create-tournament')}
          style={{ marginBottom: Spacing.md }}
        />

        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : list.length === 0 ? (
          <Card>
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              No tournaments available yet. Create one to get started!
            </Text>
          </Card>
        ) : (
          list.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => router.push({ pathname: '/tournament/[id]', params: { id: t.id } })}
            >
              <Card style={styles.card}>
                <View style={styles.row}>
                  <Text style={[styles.name, { color: colors.text }]}>{t.name}</Text>
                  <Text style={[styles.status, { color: colors.primary }]}>{t.status.toUpperCase()}</Text>
                </View>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {t.public_id} • {t.match_format} ({t.overs} Ov) • {t.tournament_type.replace('_', ' + ')}
                </Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  {t.start_date} → {t.end_date} • {t.venue || 'Venue TBA'}
                </Text>
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: Spacing.lg },
  card: { marginBottom: Spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { ...Typography.subtitle, flex: 1 },
  status: { ...Typography.caption, fontWeight: '700' },
  meta: { ...Typography.caption, marginTop: 4 },
  empty: { ...Typography.body },
});
