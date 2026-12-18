import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { MatchCard } from '@/components/MatchCard';
import { clubService } from '@/services/clubService';
import { MatchWithTeams } from '@/services/dashboardService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Club, Profile, Team, Tournament } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

export default function ClubDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [club, setClub] = useState<Club | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; role: string; profile: Profile }>>([]);
  const [matches, setMatches] = useState<MatchWithTeams[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [teamCode, setTeamCode] = useState('');
  const [attaching, setAttaching] = useState(false);

  const loadClub = useCallback(async () => {
    if (!id) return;
    try {
      const data = await clubService.getClubDetails(id);
      setClub(data.club);
      setTeams(data.teams);
      setMembers(data.members);
      setMatches(data.matches);
      setTournaments(data.tournaments);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadClub();
  }, [loadClub]);

  const handleAttachTeam = async () => {
    if (!id || !teamCode.trim()) return;
    setAttaching(true);
    try {
      await clubService.attachTeamToClub(id, teamCode);
      setTeamCode('');
      await loadClub();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to register team');
    } finally {
      setAttaching(false);
    }
  };

  if (loading || !club) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const isAdmin = club.admin_id === user?.id;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Avatar uri={club.logo_url} name={club.name} size={40} style={{ marginLeft: Spacing.md }} />
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.text }]}>{club.name}</Text>
          <Text style={[styles.sub, { color: colors.primary }]}>
            {club.public_id} • {club.location || 'Location N/A'}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {isAdmin ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Register Team to Club</Text>
            <Input
              placeholder="Team ID (TM-XXXXXX)"
              autoCapitalize="characters"
              value={teamCode}
              onChangeText={setTeamCode}
            />
            <Button title="Add Team" onPress={handleAttachTeam} loading={attaching} />
          </Card>
        ) : null}

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Club Teams ({teams.length})</Text>
          {teams.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>No teams registered yet.</Text>
          ) : (
            teams.map((t) => (
              <Pressable
                key={t.id}
                onPress={() => router.push({ pathname: '/team/[id]', params: { id: t.id } })}
                style={[styles.row, { borderBottomColor: colors.divider }]}
              >
                <Text style={[styles.rowText, { color: colors.text }]}>{t.name}</Text>
                <Text style={[styles.rowMeta, { color: colors.primary }]}>{t.public_id}</Text>
              </Pressable>
            ))
          )}
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Members ({members.length}) • Tournaments ({tournaments.length})
          </Text>
          {members.map((m) => (
            <View key={m.id} style={[styles.row, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.rowText, { color: colors.text }]}>{m.profile.full_name}</Text>
              <Text style={[styles.rowMeta, { color: colors.textSecondary }]}>{m.role.toUpperCase()}</Text>
            </View>
          ))}
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>Club Matches</Text>
        {matches.length === 0 ? (
          <Card>
            <Text style={[styles.empty, { color: colors.textSecondary }]}>No club matches yet.</Text>
          </Card>
        ) : (
          matches.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.id } })}
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderBottomWidth: 1,
  },
  headerText: { marginLeft: Spacing.sm, flex: 1 },
  title: { ...Typography.h3 },
  sub: { ...Typography.caption, fontWeight: '700' },
  scroll: { padding: Spacing.lg },
  card: { marginBottom: Spacing.md },
  cardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  sectionTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  rowText: { ...Typography.body },
  rowMeta: { ...Typography.caption, fontWeight: '700' },
  empty: { ...Typography.body },
});
