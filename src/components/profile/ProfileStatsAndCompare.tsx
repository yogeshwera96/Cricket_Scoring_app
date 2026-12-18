import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { OptionItem, OptionSelector } from '@/components/ui/OptionSelector';
import { WagonWheelSvg } from '@/components/WagonWheelSvg';
import { AggregatedPlayerStats } from '@/engine/statsCalculator';
import { playerProfileService, StatsFilterType } from '@/services/playerProfileService';
import { useThemeColors } from '@/store/useThemeStore';
import { PlayerStatistics, Profile, WagonWheelShot } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

const FILTER_OPTIONS: OptionItem<StatsFilterType>[] = [
  { label: 'Career', value: 'career' },
  { label: 'Season', value: 'season' },
  { label: 'Format', value: 'format' },
  { label: 'Tournament', value: 'tournament' },
  { label: 'Team', value: 'team' },
];

const FORMAT_OPTIONS: OptionItem<string>[] = [
  { label: 'T20', value: 'T20' },
  { label: 'T10', value: 'T10' },
  { label: 'ODI', value: 'ODI' },
  { label: 'Test', value: 'Test' },
];

export function StatisticsTab({
  filterType,
  filterValue,
  onChangeFilter,
  stats,
  fielding,
  shots,
  loading,
}: {
  filterType: StatsFilterType;
  filterValue: string;
  onChangeFilter: (type: StatsFilterType, value: string) => void;
  stats: AggregatedPlayerStats;
  fielding: { catches: number; runOuts: number; stumpings: number; directHits: number };
  shots: WagonWheelShot[];
  loading: boolean;
}) {
  const colors = useThemeColors();

  return (
    <View>
      <Card style={styles.card}>
        <OptionSelector
          label="Filter Statistics"
          options={FILTER_OPTIONS}
          value={filterType}
          onChange={(t) =>
            onChangeFilter(
              t,
              t === 'season' ? String(new Date().getFullYear()) : t === 'format' ? 'T20' : '',
            )
          }
        />
        {filterType === 'format' ? (
          <OptionSelector
            label="Match Format"
            options={FORMAT_OPTIONS}
            value={filterValue || 'T20'}
            onChange={(v) => onChangeFilter('format', v)}
          />
        ) : null}
        {filterType === 'season' ? (
          <Input
            label="Season Year"
            value={filterValue}
            keyboardType="number-pad"
            onChangeText={(v) => onChangeFilter('season', v)}
          />
        ) : null}
      </Card>

      {loading ? <ActivityIndicator color={colors.primary} style={{ marginBottom: 12 }} /> : null}

      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Batting Statistics</Text>
        <StatTable
          rows={[
            ['Matches', String(stats.matches)],
            ['Innings', String(stats.inningsBatted)],
            ['Not Outs', String(stats.notOuts)],
            ['Runs', String(stats.runs)],
            ['Balls Faced', String(stats.ballsFaced)],
            ['Highest Score', `${stats.highestScore}${stats.highestScoreNotOut ? '*' : ''}`],
            ['Average', String(stats.battingAverage)],
            ['Strike Rate', String(stats.battingStrikeRate)],
            ['4s / 6s', `${stats.fours} / ${stats.sixes}`],
            ['50s / 100s', `${stats.fifties} / ${stats.hundreds}`],
            ['Ducks', String(stats.ducks)],
          ]}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Wagon Wheel</Text>
        <WagonWheelSvg shots={shots} size={240} />
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Bowling Statistics</Text>
        <StatTable
          rows={[
            ['Matches', String(stats.matches)],
            ['Innings', String(stats.inningsBowled)],
            ['Overs', stats.oversBowled],
            ['Legal Balls', String(stats.legalBallsBowled)],
            ['Maidens', String(stats.maidens)],
            ['Runs Conceded', String(stats.runsConceded)],
            ['Wickets', String(stats.wickets)],
            ['Economy', String(stats.bowlingEconomy)],
            ['Bowling Average', String(stats.bowlingAverage)],
            ['Bowling Strike Rate', String(stats.bowlingStrikeRate)],
            [
              'Best Figures',
              stats.bestBowlingWickets > 0
                ? `${stats.bestBowlingWickets}/${stats.bestBowlingRuns}`
                : '—',
            ],
            ['Dot Balls', String(stats.dotBalls)],
          ]}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Fielding Statistics</Text>
        <StatTable
          rows={[
            ['Catches', String(fielding.catches)],
            ['Run-Outs', String(fielding.runOuts)],
            ['Stumpings', String(fielding.stumpings)],
            ['Direct-Hit Run-Outs', String(fielding.directHits)],
          ]}
        />
      </Card>
    </View>
  );
}

export function CompareTab({
  myProfile,
  myStats,
}: {
  myProfile: Profile | null;
  myStats: PlayerStatistics | null;
}) {
  const colors = useThemeColors();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Array<{ profile: Profile; stats: PlayerStatistics | null }>>(
    [],
  );
  const [target, setTarget] = useState<{ profile: Profile; stats: PlayerStatistics | null } | null>(
    null,
  );

  const handleSearch = async () => {
    setSearching(true);
    try {
      const list = await playerProfileService.searchPlayers(query);
      setResults(list.filter((r) => r.profile.id !== myProfile?.id));
    } finally {
      setSearching(false);
    }
  };

  const compareRows = target
    ? [
        ['Matches', myStats?.matches_played ?? 0, target.stats?.matches_played ?? 0],
        ['Runs', myStats?.runs_scored ?? 0, target.stats?.runs_scored ?? 0],
        ['Bat Avg', myStats?.batting_average ?? 0, target.stats?.batting_average ?? 0],
        ['Bat SR', myStats?.batting_strike_rate ?? 0, target.stats?.batting_strike_rate ?? 0],
        ['Wickets', myStats?.wickets ?? 0, target.stats?.wickets ?? 0],
        ['Bowl Econ', myStats?.bowling_economy ?? 0, target.stats?.bowling_economy ?? 0],
        ['Catches', myStats?.catches ?? 0, target.stats?.catches ?? 0],
      ]
    : [];

  return (
    <View>
      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Compare With Another Player</Text>
        <Input
          label="Search by Name or Player ID (PLY-...)"
          placeholder="e.g. Virat or PLY-A1B2C3"
          value={query}
          onChangeText={setQuery}
        />
        <Button title="Search Player" onPress={handleSearch} loading={searching} />

        {results.map((item) => (
          <Pressable
            key={item.profile.id}
            onPress={() => setTarget(item)}
            style={[styles.searchRow, { borderBottomColor: colors.divider }]}
          >
            <Avatar uri={item.profile.avatar_url} name={item.profile.full_name} size={36} />
            <View style={{ marginLeft: Spacing.sm, flex: 1 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                {item.profile.full_name}
              </Text>
              <Text style={[styles.meta, { color: colors.primary }]}>{item.profile.public_id}</Text>
            </View>
            <Text style={[styles.selectText, { color: colors.primary }]}>Compare</Text>
          </Pressable>
        ))}
      </Card>

      {target ? (
        <Card style={styles.card}>
          <View style={styles.compareHeader}>
            <Text style={[styles.compName, { color: colors.primary }]} numberOfLines={1}>
              {myProfile?.full_name ?? 'You'}
            </Text>
            <Text style={[styles.vsText, { color: colors.textMuted }]}>VS</Text>
            <Text style={[styles.compName, { color: colors.info }]} numberOfLines={1}>
              {target.profile.full_name}
            </Text>
          </View>

          {compareRows.map(([label, aVal, bVal]) => (
            <View key={String(label)} style={[styles.compRow, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.compVal, { color: colors.text }]}>{String(aVal)}</Text>
              <Text style={[styles.compMetric, { color: colors.textSecondary }]}>
                {String(label)}
              </Text>
              <Text style={[styles.compVal, { color: colors.text }]}>{String(bVal)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

function StatTable({ rows }: { rows: [string, string][] }) {
  const colors = useThemeColors();
  return (
    <View>
      {rows.map(([label, val]) => (
        <View key={label} style={[styles.statRow, { borderBottomColor: colors.divider }]}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{label}</Text>
          <Text style={[styles.rowVal, { color: colors.text }]}>{val}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md },
  cardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  rowLabel: { ...Typography.body },
  rowVal: { ...Typography.body, fontWeight: '700' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  meta: { ...Typography.caption },
  selectText: { ...Typography.caption, fontWeight: '700' },
  compareHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  compName: { ...Typography.subtitle, flex: 1, textAlign: 'center' },
  vsText: { ...Typography.caption, fontWeight: '700', marginHorizontal: Spacing.sm },
  compRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  compVal: { ...Typography.subtitle, flex: 1, textAlign: 'center' },
  compMetric: { ...Typography.caption, flex: 1, textAlign: 'center' },
});
