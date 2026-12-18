import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { MatchCard } from '@/components/MatchCard';
import {
  dashboardService,
  LeaderboardEntry,
  MatchWithTeams,
  RecentMatchPerformance,
} from '@/services/dashboardService';
import { supabase } from '@/services/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { PlayerStatistics, Tournament } from '@/types/database';
import { Radii, Spacing, Typography } from '@/theme/tokens';

interface QuickAction {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: '/(drawer)/start-match' | '/(drawer)/my-teams' | '/(drawer)/create-tournament' | '/(drawer)/register-club';
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Start Match', icon: 'play-circle', route: '/(drawer)/start-match' },
  { label: 'Create Team', icon: 'people', route: '/(drawer)/my-teams' },
  { label: 'Create Tournament', icon: 'trophy', route: '/(drawer)/create-tournament' },
  { label: 'Register Club', icon: 'shield', route: '/(drawer)/register-club' },
];

export default function HomeScreen() {
  const colors = useThemeColors();
  const { user, profile } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveMatches, setLiveMatches] = useState<MatchWithTeams[]>([]);
  const [upcomingMatches, setUpcomingMatches] = useState<MatchWithTeams[]>([]);
  const [completedMatches, setCompletedMatches] = useState<MatchWithTeams[]>([]);
  const [playerStats, setPlayerStats] = useState<PlayerStatistics | null>(null);
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const [recentFive, setRecentFive] = useState<RecentMatchPerformance[]>([]);
  const [topBatsmen, setTopBatsmen] = useState<LeaderboardEntry[]>([]);
  const [topBowlers, setTopBowlers] = useState<LeaderboardEntry[]>([]);
  const [topAllRounders, setTopAllRounders] = useState<LeaderboardEntry[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);

  const loadDashboard = useCallback(async () => {
    try {
      const [live, upcoming, completed, boards, tourns] = await Promise.all([
        dashboardService.getMatchesByStatus('live', 5),
        dashboardService.getMatchesByStatus('upcoming', 5),
        dashboardService.getMatchesByStatus('completed', 5),
        dashboardService.getLeaderboards(),
        dashboardService.getUpcomingTournaments(5),
      ]);

      setLiveMatches(live);
      setUpcomingMatches(upcoming);
      setCompletedMatches(completed);
      setTopBatsmen(boards.topBatsmen);
      setTopBowlers(boards.topBowlers);
      setTopAllRounders(boards.topAllRounders);
      setTournaments(tourns);

      if (user) {
        const [rankData, recent] = await Promise.all([
          dashboardService.getPlayerStatsWithRank(user.id),
          dashboardService.getRecentFivePerformances(user.id),
        ]);
        setPlayerStats(rankData.stats);
        setPlayerRank(rankData.rank);
        setRecentFive(recent);
      }
    } catch {
      // Silently preserve current state on transient network errors
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadDashboard();

    // Real-time live score updates
    const channel = supabase
      .channel('home_live_scores')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => loadDashboard(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'innings' },
        () => loadDashboard(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadDashboard]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboard();
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        {/* Quick Actions */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick Actions</Text>
        <View style={styles.actionsGrid}>
          {QUICK_ACTIONS.map((action) => (
            <Pressable
              key={action.label}
              onPress={() => router.push(action.route)}
              style={[
                styles.actionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={[styles.actionIcon, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name={action.icon} size={22} color={colors.primary} />
              </View>
              <Text style={[styles.actionLabel, { color: colors.text }]}>{action.label}</Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : null}

        {/* Live Matches */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Live Matches</Text>
          <Text style={[styles.liveIndicator, { color: colors.liveBadge }]}>● REALTIME</Text>
        </View>
        {liveMatches.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No live matches right now. Tap Start Match to begin scoring!
            </Text>
          </Card>
        ) : (
          liveMatches.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.id } })}
            />
          ))
        )}

        {/* Logged-in Player Stats */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Your Career Snapshot ({profile?.public_id ?? 'Player'})
        </Text>
        <Card style={styles.statsCard}>
          <View style={styles.statsGrid}>
            <StatPill label="Matches" value={String(playerStats?.matches_played ?? 0)} />
            <StatPill label="Runs" value={String(playerStats?.runs_scored ?? 0)} />
            <StatPill label="Wickets" value={String(playerStats?.wickets ?? 0)} />
            <StatPill label="Bat Avg" value={String(playerStats?.batting_average ?? 0)} />
            <StatPill label="Strike Rate" value={String(playerStats?.batting_strike_rate ?? 0)} />
            <StatPill label="Economy" value={String(playerStats?.bowling_economy ?? 0)} />
            <StatPill label="Rank" value={playerRank ? `#${playerRank}` : '—'} />
          </View>

          {recentFive.length > 0 ? (
            <View style={[styles.recentBox, { borderTopColor: colors.divider }]}>
              <Text style={[styles.subTitle, { color: colors.textSecondary }]}>
                Recent 5 Performances
              </Text>
              {recentFive.map((item) => (
                <View key={item.matchId} style={styles.recentRow}>
                  <Text style={[styles.recentOpp, { color: colors.text }]} numberOfLines={1}>
                    {item.opponentName}
                  </Text>
                  <Text style={[styles.recentPerf, { color: colors.primary }]}>
                    {item.runs}({item.balls}) • {item.wickets}/{item.runsConceded}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        {/* Upcoming Matches */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Upcoming Matches</Text>
        {upcomingMatches.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No upcoming fixtures scheduled.
            </Text>
          </Card>
        ) : (
          upcomingMatches.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.id } })}
            />
          ))
        )}

        {/* Recent Completed Matches */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Completed Matches</Text>
        {completedMatches.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No completed matches yet.
            </Text>
          </Card>
        ) : (
          completedMatches.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.id } })}
            />
          ))
        )}

        {/* Leaderboards */}
        <LeaderboardCard
          title="Top Batsmen"
          entries={topBatsmen}
          metricFormatter={(e) => `${e.stats.runs_scored} runs`}
        />
        <LeaderboardCard
          title="Top Bowlers"
          entries={topBowlers}
          metricFormatter={(e) => `${e.stats.wickets} wkts`}
        />
        <LeaderboardCard
          title="All-Rounder Leaderboard"
          entries={topAllRounders}
          metricFormatter={(e) => `${e.score} pts`}
        />

        {/* Upcoming Tournaments */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Upcoming Tournaments</Text>
        {tournaments.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No upcoming tournaments found.
            </Text>
          </Card>
        ) : (
          tournaments.map((t) => (
            <Card key={t.id} style={styles.tournamentCard}>
              <Text style={[styles.tournName, { color: colors.text }]}>{t.name}</Text>
              <Text style={[styles.tournMeta, { color: colors.textSecondary }]}>
                {t.match_format} • {t.overs} Ov • {t.venue || 'TBA'} • {t.start_date}
              </Text>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.statPill, { backgroundColor: colors.surfaceElevated }]}>
      <Text style={[styles.statValue, { color: colors.primary }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

function LeaderboardCard({
  title,
  entries,
  metricFormatter,
}: {
  title: string;
  entries: LeaderboardEntry[];
  metricFormatter: (entry: LeaderboardEntry) => string;
}) {
  const colors = useThemeColors();
  return (
    <Card style={styles.boardCard}>
      <Text style={[styles.boardTitle, { color: colors.text }]}>{title}</Text>
      {entries.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
          No match statistics recorded yet.
        </Text>
      ) : (
        entries.map((entry, index) => (
          <View key={entry.player.id} style={[styles.boardRow, { borderBottomColor: colors.divider }]}>
            <Text style={[styles.rankNum, { color: colors.textMuted }]}>#{index + 1}</Text>
            <Avatar uri={entry.player.avatar_url} name={entry.player.full_name} size={30} />
            <Text style={[styles.boardName, { color: colors.text }]} numberOfLines={1}>
              {entry.player.full_name}
            </Text>
            <Text style={[styles.boardMetric, { color: colors.primary }]}>
              {metricFormatter(entry)}
            </Text>
          </View>
        ))
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  loader: { marginVertical: Spacing.lg },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { ...Typography.subtitle, marginBottom: Spacing.sm, marginTop: Spacing.sm },
  liveIndicator: { ...Typography.label, fontWeight: '800' },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  actionCard: {
    width: '48.5%',
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    alignItems: 'center',
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  actionLabel: { ...Typography.caption, fontWeight: '700', textAlign: 'center' },
  emptyCard: { marginBottom: Spacing.md },
  emptyText: { ...Typography.body },
  statsCard: { marginBottom: Spacing.md },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  statPill: {
    width: '31%',
    borderRadius: Radii.md,
    padding: Spacing.sm,
    alignItems: 'center',
  },
  statValue: { ...Typography.h3 },
  statLabel: { ...Typography.caption, marginTop: 2 },
  recentBox: { marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1 },
  subTitle: { ...Typography.caption, fontWeight: '700', marginBottom: 6 },
  recentRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  recentOpp: { ...Typography.caption, flex: 1, marginRight: Spacing.sm },
  recentPerf: { ...Typography.caption, fontWeight: '700' },
  boardCard: { marginBottom: Spacing.md },
  boardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  rankNum: { ...Typography.caption, fontWeight: '700', width: 28 },
  boardName: { ...Typography.body, flex: 1, marginLeft: Spacing.sm },
  boardMetric: { ...Typography.caption, fontWeight: '700' },
  tournamentCard: { marginBottom: Spacing.sm },
  tournName: { ...Typography.subtitle },
  tournMeta: { ...Typography.caption, marginTop: 2 },
});
