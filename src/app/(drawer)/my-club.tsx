import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { clubService } from '@/services/clubService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Club } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

export default function MyClubScreen() {
  const colors = useThemeColors();
  const { user } = useAuthStore();
  const [clubs, setClubs] = useState<Array<{ club: Club; role: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadClubs = useCallback(async () => {
    if (!user) return;
    try {
      const list = await clubService.getUserClubs(user.id);
      setClubs(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadClubs();
  }, [loadClubs]);

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadClubs();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <Button
          title="Register New Club"
          onPress={() => router.push('/(drawer)/register-club')}
          style={{ marginBottom: Spacing.md }}
        />

        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : clubs.length === 0 ? (
          <Card>
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              You are not a member of any club yet.
            </Text>
          </Card>
        ) : (
          clubs.map((item) => (
            <Pressable
              key={item.club.id}
              onPress={() => router.push({ pathname: '/club/[id]', params: { id: item.club.id } })}
            >
              <Card style={styles.card}>
                <View style={styles.row}>
                  <Avatar uri={item.club.logo_url} name={item.club.name} size={48} />
                  <View style={styles.info}>
                    <Text style={[styles.name, { color: colors.text }]}>{item.club.name}</Text>
                    <Text style={[styles.meta, { color: colors.primary }]}>
                      {item.club.public_id} • {item.role.toUpperCase()} • {item.club.location || 'Location N/A'}
                    </Text>
                  </View>
                </View>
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
  row: { flexDirection: 'row', alignItems: 'center' },
  info: { marginLeft: Spacing.md, flex: 1 },
  name: { ...Typography.subtitle },
  meta: { ...Typography.caption, marginTop: 2 },
  empty: { ...Typography.body },
});
