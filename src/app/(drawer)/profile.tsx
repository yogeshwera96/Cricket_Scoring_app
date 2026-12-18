import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ClubsTab,
  InsightsTab,
  MatchesTab,
  OverviewTab,
  TeamsTab,
  TournamentsTab,
} from '@/components/profile/ProfileTabs';
import { CompareTab, StatisticsTab } from '@/components/profile/ProfileStatsAndCompare';
import { aggregateFromScorecards, AggregatedPlayerStats } from '@/engine/statsCalculator';
import { dashboardService, RecentMatchPerformance } from '@/services/dashboardService';
import {
  PlayerMatchEntry,
  playerProfileService,
  StatsFilterType,
} from '@/services/playerProfileService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Club, PlayerStatistics, Team, Tournament, WagonWheelShot } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

const TABS = [
  'Overview',
  'Statistics',
  'Matches',
  'Teams',
  'Tournaments',
  'Clubs',
  'Insights',
  'Compare',
] as const;

const EMPTY_AGGREGATED: AggregatedPlayerStats = aggregateFromScorecards([], [], 0);

export default function ProfileScreen() {
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const { user, profile } = useAuthStore();

  const pagerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(true);

  const [careerStats, setCareerStats] = useState<PlayerStatistics | null>(null);
  const [rank, setRank] = useState<number | null>(null);
  const [recentFive, setRecentFive] = useState<RecentMatchPerformance[]>([]);

  const [filterType, setFilterType] = useState<StatsFilterType>('career');
  const [filterValue, setFilterValue] = useState('');
  const [statsLoading, setStatsLoading] = useState(false);
  const [filteredStats, setFilteredStats] = useState<AggregatedPlayerStats>(EMPTY_AGGREGATED);
  const [fielding, setFielding] = useState({
    catches: 0,
    runOuts: 0,
    stumpings: 0,
    directHits: 0,
  });
  const [shots, setShots] = useState<WagonWheelShot[]>([]);

  const [matches, setMatches] = useState<PlayerMatchEntry[]>([]);
  const [teams, setTeams] = useState<Array<{ team: Team; role: string; status: string }>>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [clubs, setClubs] = useState<Array<{ club: Club; role: string }>>([]);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [rankData, recent, mList, tList, trnList, cList, statRes] = await Promise.all([
        dashboardService.getPlayerStatsWithRank(user.id),
        dashboardService.getRecentFivePerformances(user.id),
        playerProfileService.getPlayerMatches(user.id),
        playerProfileService.getPlayerTeams(user.id),
        playerProfileService.getPlayerTournaments(user.id),
        playerProfileService.getPlayerClubs(user.id),
        playerProfileService.getFilteredStats(user.id, { type: 'career' }),
      ]);

      setCareerStats(rankData.stats);
      setRank(rankData.rank);
      setRecentFive(recent);
      setMatches(mList);
      setTeams(tList);
      setTournaments(trnList);
      setClubs(cList);
      setFilteredStats(statRes.aggregated);
      setFielding(statRes.fielding);
      setShots(statRes.wagonWheelShots);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleFilterChange = async (type: StatsFilterType, value: string) => {
    setFilterType(type);
    setFilterValue(value);
    if (!user) return;
    setStatsLoading(true);
    try {
      const res = await playerProfileService.getFilteredStats(user.id, { type, value });
      setFilteredStats(res.aggregated);
      setFielding(res.fielding);
      setShots(res.wagonWheelShots);
    } finally {
      setStatsLoading(false);
    }
  };

  const selectTab = (index: number) => {
    setActiveTab(index);
    pagerRef.current?.scrollTo({ x: index * width, animated: true });
  };

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / width);
    if (idx >= 0 && idx < TABS.length) {
      setActiveTab(idx);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.tabBarWrapper, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBar}
        >
          {TABS.map((label, idx) => {
            const active = idx === activeTab;
            return (
              <Pressable
                key={label}
                onPress={() => selectTab(idx)}
                style={[
                  styles.tabItem,
                  active && { borderBottomColor: colors.primary, borderBottomWidth: 2.5 },
                ]}
              >
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? colors.primary : colors.textSecondary },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onMomentumEnd}
          keyboardShouldPersistTaps="handled"
        >
          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <OverviewTab profile={profile} stats={careerStats} rank={rank} recent={recentFive} />
          </ScrollView>

          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <StatisticsTab
              filterType={filterType}
              filterValue={filterValue}
              onChangeFilter={handleFilterChange}
              stats={filteredStats}
              fielding={fielding}
              shots={shots}
              loading={statsLoading}
            />
          </ScrollView>

          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <MatchesTab matches={matches} />
          </ScrollView>

          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <TeamsTab teams={teams} />
          </ScrollView>

          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <TournamentsTab tournaments={tournaments} />
          </ScrollView>

          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <ClubsTab clubs={clubs} />
          </ScrollView>

          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <InsightsTab stats={careerStats} recent={recentFive} />
          </ScrollView>

          <ScrollView style={{ width }} contentContainerStyle={styles.pageContent}>
            <CompareTab myProfile={profile} myStats={careerStats} />
          </ScrollView>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  tabBarWrapper: { borderBottomWidth: 1 },
  tabBar: { paddingHorizontal: Spacing.sm },
  tabItem: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  tabLabel: { ...Typography.caption, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  pageContent: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
});
