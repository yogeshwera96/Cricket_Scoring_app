import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { MatchCard } from '@/components/MatchCard';
import { MatchWithTeams } from '@/services/dashboardService';
import { TournamentPointsRow, tournamentService } from '@/services/tournamentService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Team, Tournament } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

export default function TournamentDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const { user } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<Array<{ id: string; team: Team; group_name: string; status: string }>>([]);
  const [pointsTable, setPointsTable] = useState<TournamentPointsRow[]>([]);
  const [matches, setMatches] = useState<MatchWithTeams[]>([]);

  const [teamCode, setTeamCode] = useState('');
  const [groupName, setGroupName] = useState('Group A');
  const [registering, setRegistering] = useState(false);
  const [generating, setGenerating] = useState(false);

  const loadTournament = useCallback(async () => {
    if (!id) return;
    try {
      const data = await tournamentService.getTournamentDetails(id);
      setTournament(data.tournament);
      setTeams(data.teams);
      setPointsTable(data.pointsTable);
      setMatches(data.matches);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTournament();
  }, [loadTournament]);

  const handleRegisterTeam = async () => {
    if (!id || !teamCode.trim()) return;
    setRegistering(true);
    try {
      await tournamentService.registerTeamByPublicId(id, teamCode, groupName.trim() || 'Group A');
      setTeamCode('');
      await loadTournament();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to register team');
    } finally {
      setRegistering(false);
    }
  };

  const handleGenerateFixtures = async () => {
    if (!user || !tournament) return;
    setGenerating(true);
    try {
      const count = await tournamentService.generateGroupFixtures({
        tournament,
        teamIds: teams.map((t) => t.team.id),
        createdBy: user.id,
      });
      Alert.alert('Fixtures Generated', `${count} league fixtures created.`);
      await loadTournament();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to generate fixtures');
    } finally {
      setGenerating(false);
    }
  };

  if (loading || !tournament) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const isAdmin = tournament.admin_id === user?.id;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {tournament.name}
          </Text>
          <Text style={[styles.sub, { color: colors.primary }]}>
            {tournament.public_id} • {tournament.match_format} ({tournament.overs} Ov)
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {isAdmin ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Manage Teams & Fixtures</Text>
            <Input
              label="Register Team by Team ID"
              placeholder="TM-XXXXXX"
              autoCapitalize="characters"
              value={teamCode}
              onChangeText={setTeamCode}
            />
            <Input label="Group" value={groupName} onChangeText={setGroupName} />
            <Button
              title="Register Team"
              onPress={handleRegisterTeam}
              loading={registering}
              style={{ marginBottom: Spacing.sm }}
            />
            <Button
              title="Generate Round-Robin Fixtures"
              variant="outline"
              onPress={handleGenerateFixtures}
              loading={generating}
            />
          </Card>
        ) : null}

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Points Table (NRR)</Text>
          <View style={[styles.ptRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.ptTeam, { color: colors.textMuted }]}>TEAM</Text>
            <Text style={[styles.ptNum, { color: colors.textMuted }]}>P</Text>
            <Text style={[styles.ptNum, { color: colors.textMuted }]}>W</Text>
            <Text style={[styles.ptNum, { color: colors.textMuted }]}>L</Text>
            <Text style={[styles.ptNum, { color: colors.textMuted }]}>PTS</Text>
            <Text style={[styles.ptNrr, { color: colors.textMuted }]}>NRR</Text>
          </View>
          {pointsTable.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary, marginTop: 8 }]}>
              No teams registered yet.
            </Text>
          ) : (
            pointsTable.map((row) => (
              <View key={row.id} style={[styles.ptRow, { borderBottomColor: colors.divider }]}>
                <Text style={[styles.ptTeam, { color: colors.text }]} numberOfLines={1}>
                  {row.team?.name ?? 'Team'}
                </Text>
                <Text style={[styles.ptNum, { color: colors.text }]}>{row.matches_played}</Text>
                <Text style={[styles.ptNum, { color: colors.text }]}>{row.wins}</Text>
                <Text style={[styles.ptNum, { color: colors.text }]}>{row.losses}</Text>
                <Text style={[styles.ptNum, { color: colors.primary, fontWeight: '700' }]}>
                  {row.points + row.points_adjustment}
                </Text>
                <Text style={[styles.ptNrr, { color: colors.text }]}>
                  {Number(row.net_run_rate).toFixed(2)}
                </Text>
              </View>
            ))
          )}
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Fixtures ({matches.length})
        </Text>
        {matches.length === 0 ? (
          <Card>
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              No fixtures scheduled yet.
            </Text>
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
  headerText: { marginLeft: Spacing.md, flex: 1 },
  title: { ...Typography.h3 },
  sub: { ...Typography.caption, fontWeight: '700' },
  scroll: { padding: Spacing.lg },
  card: { marginBottom: Spacing.md },
  cardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  sectionTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  ptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  ptTeam: { flex: 1, ...Typography.caption, fontWeight: '600' },
  ptNum: { width: 28, textAlign: 'center', ...Typography.caption },
  ptNrr: { width: 48, textAlign: 'right', ...Typography.caption },
  empty: { ...Typography.body },
});
