import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MatchCard } from '@/components/MatchCard';
import { getTeamPermissions } from '@/engine/permissions';
import { MatchWithTeams } from '@/services/dashboardService';
import { teamService, TeamStatsSummary } from '@/services/teamService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Profile, Team, TeamMember, TeamRole } from '@/types/database';
import { Radii, Spacing, Typography } from '@/theme/tokens';

const TEAM_TABS = ['Overview', 'Players', 'Matches', 'Statistics'] as const;

export default function TeamDashboardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const { user } = useAuthStore();

  const pagerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<Array<TeamMember & { profile: Profile }>>([]);
  const [matches, setMatches] = useState<MatchWithTeams[]>([]);
  const [stats, setStats] = useState<TeamStatsSummary | null>(null);
  const [playerPublicId, setPlayerPublicId] = useState('');
  const [addingPlayer, setAddingPlayer] = useState(false);

  const loadTeam = useCallback(async () => {
    if (!id) return;
    try {
      const data = await teamService.getTeamDashboardData(id);
      setTeam(data.team);
      setMembers(data.members);
      setMatches(data.matches);
      setStats(data.stats);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const myMembership = members.find((m) => m.player_id === user?.id);
  const effectiveRole: TeamRole | null =
    team?.admin_id === user?.id ? 'admin' : (myMembership?.role ?? null);
  const perms = getTeamPermissions(effectiveRole, myMembership?.can_edit_squad);

  const selectTab = (index: number) => {
    setActiveTab(index);
    pagerRef.current?.scrollTo({ x: index * width, animated: true });
  };

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / width);
    if (idx >= 0 && idx < TEAM_TABS.length) setActiveTab(idx);
  };

  const handleAddPlayer = async () => {
    if (!id || !playerPublicId.trim()) return;
    setAddingPlayer(true);
    try {
      await teamService.addPlayerByPublicId(id, playerPublicId);
      setPlayerPublicId('');
      await loadTeam();
    } catch (err) {
      Alert.alert('Add Player Failed', err instanceof Error ? err.message : 'Unable to add player');
    } finally {
      setAddingPlayer(false);
    }
  };

  const handleMemberAction = (member: TeamMember & { profile: Profile }) => {
    if (!team || !perms.canApproveMembership) return;
    const buttons: Array<{ text: string; onPress?: () => void; style?: 'destructive' | 'cancel' }> = [];

    if (member.status === 'pending') {
      buttons.push({
        text: 'Approve Membership',
        onPress: () => teamService.updateMemberStatus(member.id, 'active').then(loadTeam),
      });
    }
    if (perms.canAssignLeadership && member.status === 'active') {
      buttons.push(
        {
          text: 'Make Captain',
          onPress: () => teamService.updateMemberRole(team.id, member.id, member.player_id, 'captain').then(loadTeam),
        },
        {
          text: 'Make Vice-Captain',
          onPress: () => teamService.updateMemberRole(team.id, member.id, member.player_id, 'vice_captain').then(loadTeam),
        },
        {
          text: 'Make Scorer',
          onPress: () => teamService.updateMemberRole(team.id, member.id, member.player_id, 'scorer').then(loadTeam),
        },
      );
    }
    if (perms.canTransferOwnership && member.player_id !== team.admin_id && member.status === 'active') {
      buttons.push({
        text: 'Transfer Ownership',
        onPress: () => teamService.transferOwnership(team.id, team.admin_id, member.player_id).then(loadTeam),
      });
    }
    if (perms.canAddRemovePlayers && member.player_id !== team.admin_id) {
      buttons.push({
        text: 'Remove from Team',
        style: 'destructive',
        onPress: () => teamService.updateMemberStatus(member.id, 'removed').then(loadTeam),
      });
    }
    buttons.push({ text: 'Cancel', style: 'cancel' });

    Alert.alert(member.profile.full_name, `Role: ${member.role} (${member.status})`, buttons);
  };

  if (loading || !team) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Avatar uri={team.logo_url} name={team.name} size={40} style={{ marginLeft: Spacing.md }} />
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {team.name}
          </Text>
          <Text style={[styles.sub, { color: colors.primary }]}>
            {team.public_id} • {team.city || 'No city'}
          </Text>
        </View>
      </View>

      <View style={[styles.tabBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {TEAM_TABS.map((lbl, idx) => {
          const active = idx === activeTab;
          return (
            <Pressable
              key={lbl}
              onPress={() => selectTab(idx)}
              style={[
                styles.tabItem,
                active && { borderBottomColor: colors.primary, borderBottomWidth: 2.5 },
              ]}
            >
              <Text style={[styles.tabText, { color: active ? colors.primary : colors.textSecondary }]}>
                {lbl}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
      >
        {/* 1. TEAM OVERVIEW */}
        <ScrollView style={{ width }} contentContainerStyle={styles.page}>
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Team Overview</Text>
            <View style={styles.grid}>
              <MetricBox label="Matches" value={String(stats?.matchesPlayed ?? 0)} />
              <MetricBox label="Wins" value={String(stats?.wins ?? 0)} />
              <MetricBox label="Losses" value={String(stats?.losses ?? 0)} />
              <MetricBox label="Ties" value={String(stats?.ties ?? 0)} />
              <MetricBox label="No Result" value={String(stats?.noResults ?? 0)} />
              <MetricBox label="Win %" value={`${stats?.winPercentage ?? 0}%`} />
            </View>
          </Card>
          {team.description ? (
            <Card style={styles.card}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>About</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{team.description}</Text>
            </Card>
          ) : null}
        </ScrollView>

        {/* 2. PLAYERS */}
        <ScrollView style={{ width }} contentContainerStyle={styles.page}>
          {perms.canAddRemovePlayers ? (
            <Card style={styles.card}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Add Player by ID</Text>
              <Input
                placeholder="PLY-XXXXXX"
                autoCapitalize="characters"
                value={playerPublicId}
                onChangeText={setPlayerPublicId}
              />
              <Button title="Add Player" onPress={handleAddPlayer} loading={addingPlayer} />
            </Card>
          ) : null}

          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Squad ({members.length})
            </Text>
            {members.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => handleMemberAction(m)}
                style={[styles.memberRow, { borderBottomColor: colors.divider }]}
              >
                <Avatar uri={m.profile.avatar_url} name={m.profile.full_name} size={40} />
                <View style={styles.memberInfo}>
                  <Text style={[styles.memberName, { color: colors.text }]}>
                    {m.profile.full_name}
                  </Text>
                  <Text style={[styles.memberMeta, { color: colors.textSecondary }]}>
                    {m.profile.public_id} • {m.role.replace('_', ' ').toUpperCase()} ({m.status})
                  </Text>
                </View>
                {perms.canApproveMembership ? (
                  <Ionicons name="ellipsis-vertical" size={18} color={colors.textMuted} />
                ) : null}
              </Pressable>
            ))}
          </Card>
        </ScrollView>

        {/* 3. MATCHES */}
        <ScrollView style={{ width }} contentContainerStyle={styles.page}>
          {matches.length === 0 ? (
            <Card>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                No matches played or scheduled for this team yet.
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

        {/* 4. STATISTICS */}
        <ScrollView style={{ width }} contentContainerStyle={styles.page}>
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Team Batting & Records</Text>
            <StatLine label="Total Runs Scored" value={String(stats?.totalRuns ?? 0)} />
            <StatLine label="Highest Team Total" value={String(stats?.highestTotal ?? 0)} />
            <StatLine label="Lowest Team Total" value={String(stats?.lowestTotal ?? 0)} />
          </Card>
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Team Bowling & Outcomes</Text>
            <StatLine label="Total Wickets Taken" value={String(stats?.totalWickets ?? 0)} />
            <StatLine label="Successful Chases" value={String(stats?.successfulChases ?? 0)} />
            <StatLine label="Successful Defences" value={String(stats?.successfulDefences ?? 0)} />
          </Card>
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.metricBox, { backgroundColor: colors.surfaceElevated }]}>
      <Text style={[styles.metricVal, { color: colors.primary }]}>{value}</Text>
      <Text style={[styles.metricLbl, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

function StatLine({ label, value }: { label: string; value: string }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.statLine, { borderBottomColor: colors.divider }]}>
      <Text style={[styles.body, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.statVal, { color: colors.text }]}>{value}</Text>
    </View>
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
  tabBar: { flexDirection: 'row', borderBottomWidth: 1 },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  tabText: { ...Typography.caption, fontWeight: '700' },
  page: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  card: { marginBottom: Spacing.md },
  cardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  body: { ...Typography.body },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  metricBox: { width: '31%', padding: Spacing.sm, borderRadius: Radii.md, alignItems: 'center' },
  metricVal: { ...Typography.h3 },
  metricLbl: { ...Typography.caption },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  memberInfo: { marginLeft: Spacing.md, flex: 1 },
  memberName: { ...Typography.subtitle },
  memberMeta: { ...Typography.caption },
  statLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  statVal: { ...Typography.subtitle },
});
