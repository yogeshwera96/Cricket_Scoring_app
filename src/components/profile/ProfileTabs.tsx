import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { RecentMatchPerformance } from '@/services/dashboardService';
import { PlayerMatchEntry } from '@/services/playerProfileService';
import { useThemeColors } from '@/store/useThemeStore';
import { Club, PlayerStatistics, Profile, Team, Tournament } from '@/types/database';
import { Radii, Spacing, Typography } from '@/theme/tokens';

export function OverviewTab({
  profile,
  stats,
  rank,
  recent,
}: {
  profile: Profile | null;
  stats: PlayerStatistics | null;
  rank: number | null;
  recent: RecentMatchPerformance[];
}) {
  const colors = useThemeColors();
  const bestBowl =
    stats && stats.best_bowling_wickets > 0
      ? `${stats.best_bowling_wickets}/${stats.best_bowling_runs}`
      : '—';

  const items = [
    { label: 'Matches', value: String(stats?.matches_played ?? 0) },
    { label: 'Innings', value: String(stats?.innings_batted ?? 0) },
    { label: 'Runs', value: String(stats?.runs_scored ?? 0) },
    { label: 'Wickets', value: String(stats?.wickets ?? 0) },
    {
      label: 'High Score',
      value: `${stats?.highest_score ?? 0}${stats?.highest_score_not_out ? '*' : ''}`,
    },
    { label: 'Bat Avg', value: String(stats?.batting_average ?? 0) },
    { label: 'Bat SR', value: String(stats?.batting_strike_rate ?? 0) },
    { label: 'Bowl Avg', value: String(stats?.bowling_average ?? 0) },
    { label: 'Economy', value: String(stats?.bowling_economy ?? 0) },
    { label: 'Best Bowl', value: bestBowl },
    { label: 'Catches', value: String(stats?.catches ?? 0) },
    { label: 'Ranking', value: rank ? `#${rank}` : '—' },
  ];

  return (
    <View>
      <Card style={styles.card}>
        <View style={styles.profileRow}>
          <Avatar uri={profile?.avatar_url} name={profile?.full_name} size={64} />
          <View style={styles.profileInfo}>
            <Text style={[styles.name, { color: colors.text }]}>
              {profile?.full_name ?? 'Cricket Player'}
            </Text>
            <Text style={[styles.pid, { color: colors.primary }]}>
              {profile?.public_id ?? 'PLY-...'}
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {profile?.playing_role.replace('_', ' ').toUpperCase()} •{' '}
              {profile?.city || 'City not set'}
            </Text>
          </View>
        </View>
        {profile?.bio ? (
          <Text style={[styles.bio, { color: colors.textSecondary }]}>{profile.bio}</Text>
        ) : null}
        <Button
          title="Edit Profile"
          variant="outline"
          onPress={() => router.push('/(auth)/profile-setup')}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Career Overview</Text>
        <View style={styles.grid}>
          {items.map((item) => (
            <View
              key={item.label}
              style={[styles.gridCell, { backgroundColor: colors.surfaceElevated }]}
            >
              <Text style={[styles.cellVal, { color: colors.primary }]}>{item.value}</Text>
              <Text style={[styles.cellLbl, { color: colors.textSecondary }]}>{item.label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Recent Performances</Text>
        {recent.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            No recent match performances recorded yet.
          </Text>
        ) : (
          recent.map((r) => (
            <View key={r.matchId} style={[styles.listRow, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                {r.opponentName}
              </Text>
              <Text style={[styles.rowRight, { color: colors.primary }]}>
                {r.runs}({r.balls}) • {r.wickets}/{r.runsConceded}
              </Text>
            </View>
          ))
        )}
      </Card>
    </View>
  );
}

export function MatchesTab({ matches }: { matches: PlayerMatchEntry[] }) {
  const colors = useThemeColors();
  if (matches.length === 0) {
    return (
      <Card>
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          You have not played any recorded matches yet.
        </Text>
      </Card>
    );
  }
  return (
    <View>
      {matches.map((m) => (
        <Pressable
          key={m.matchId}
          onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.matchId } })}
        >
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {m.teamAName} vs {m.teamBName}
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {m.format} • {m.venue} • {m.matchDate}
            </Text>
            {m.batting ? (
              <Text style={[styles.perfLine, { color: colors.primary }]}>
                Bat: {m.batting.runs} ({m.batting.balls_faced}) • 4s: {m.batting.fours} • 6s:{' '}
                {m.batting.sixes}
              </Text>
            ) : null}
            {m.bowling ? (
              <Text style={[styles.perfLine, { color: colors.info }]}>
                Bowl: {m.bowling.overs}-{m.bowling.maidens}-{m.bowling.runs_conceded}-
                {m.bowling.wickets}
              </Text>
            ) : null}
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

export function TeamsTab({ teams }: { teams: Array<{ team: Team; role: string; status: string }> }) {
  const colors = useThemeColors();
  return (
    <Card>
      <Text style={[styles.cardTitle, { color: colors.text }]}>Teams</Text>
      {teams.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          You are not a member of any teams yet.
        </Text>
      ) : (
        teams.map((item) => (
          <View key={item.team.id} style={[styles.listRow, { borderBottomColor: colors.divider }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{item.team.name}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {item.team.public_id} • {item.team.city || 'No city'}
              </Text>
            </View>
            <Text style={[styles.badge, { color: colors.primary }]}>
              {item.role.toUpperCase()}
            </Text>
          </View>
        ))
      )}
    </Card>
  );
}

export function TournamentsTab({ tournaments }: { tournaments: Tournament[] }) {
  const colors = useThemeColors();
  return (
    <Card>
      <Text style={[styles.cardTitle, { color: colors.text }]}>Tournaments</Text>
      {tournaments.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          No tournament participation recorded yet.
        </Text>
      ) : (
        tournaments.map((t) => (
          <View key={t.id} style={[styles.listRow, { borderBottomColor: colors.divider }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{t.name}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {t.match_format} • {t.start_date} to {t.end_date}
              </Text>
            </View>
            <Text style={[styles.badge, { color: colors.info }]}>{t.status.toUpperCase()}</Text>
          </View>
        ))
      )}
    </Card>
  );
}

export function ClubsTab({ clubs }: { clubs: Array<{ club: Club; role: string }> }) {
  const colors = useThemeColors();
  return (
    <Card>
      <Text style={[styles.cardTitle, { color: colors.text }]}>Clubs</Text>
      {clubs.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          Not registered with any clubs yet.
        </Text>
      ) : (
        clubs.map((c) => (
          <View key={c.club.id} style={[styles.listRow, { borderBottomColor: colors.divider }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{c.club.name}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {c.club.public_id} • {c.club.location || 'Location N/A'}
              </Text>
            </View>
            <Text style={[styles.badge, { color: colors.primary }]}>{c.role.toUpperCase()}</Text>
          </View>
        ))
      )}
    </Card>
  );
}

export function InsightsTab({
  stats,
  recent,
}: {
  stats: PlayerStatistics | null;
  recent: RecentMatchPerformance[];
}) {
  const colors = useThemeColors();
  const boundaryRuns = (stats?.fours ?? 0) * 4 + (stats?.sixes ?? 0) * 6;
  const boundaryPct =
    stats && stats.runs_scored > 0
      ? ((boundaryRuns / stats.runs_scored) * 100).toFixed(1)
      : '0.0';
  const dotPct =
    stats && stats.legal_balls_bowled > 0
      ? ((stats.dot_balls / stats.legal_balls_bowled) * 100).toFixed(1)
      : '0.0';
  const maxRuns = Math.max(1, ...recent.map((r) => r.runs));

  return (
    <View>
      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Performance Indicators</Text>
        <View style={styles.insightRow}>
          <Text style={[styles.rowTitle, { color: colors.textSecondary }]}>Boundary Run %</Text>
          <Text style={[styles.rowRight, { color: colors.primary }]}>{boundaryPct}%</Text>
        </View>
        <View style={styles.insightRow}>
          <Text style={[styles.rowTitle, { color: colors.textSecondary }]}>Bowling Dot Ball %</Text>
          <Text style={[styles.rowRight, { color: colors.info }]}>{dotPct}%</Text>
        </View>
        <View style={styles.insightRow}>
          <Text style={[styles.rowTitle, { color: colors.textSecondary }]}>MVP Awards</Text>
          <Text style={[styles.rowRight, { color: colors.accent }]}>{stats?.mvp_awards ?? 0}</Text>
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Recent Scoring Trend</Text>
        {recent.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            Play matches to unlock scoring trend charts.
          </Text>
        ) : (
          <View style={styles.barChart}>
            {recent.map((r) => {
              const heightPct = Math.max(10, Math.round((r.runs / maxRuns) * 100));
              return (
                <View key={r.matchId} style={styles.barCol}>
                  <Text style={[styles.barVal, { color: colors.text }]}>{r.runs}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { height: `${heightPct}%`, backgroundColor: colors.primary },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLbl, { color: colors.textMuted }]} numberOfLines={1}>
                    {r.matchDate.slice(5)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md },
  profileInfo: { marginLeft: Spacing.md, flex: 1 },
  name: { ...Typography.h3 },
  pid: { ...Typography.caption, fontWeight: '700', marginTop: 2 },
  meta: { ...Typography.caption, marginTop: 2 },
  bio: { ...Typography.body, marginBottom: Spacing.md },
  cardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  gridCell: { width: '31%', padding: Spacing.sm, borderRadius: Radii.md, alignItems: 'center' },
  cellVal: { ...Typography.h3 },
  cellLbl: { ...Typography.caption, marginTop: 2 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  rowTitle: { ...Typography.body, flex: 1, marginRight: Spacing.sm },
  rowRight: { ...Typography.caption, fontWeight: '700' },
  badge: { ...Typography.caption, fontWeight: '700' },
  perfLine: { ...Typography.caption, fontWeight: '700', marginTop: 4 },
  empty: { ...Typography.body },
  insightRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  barChart: { flexDirection: 'row', alignItems: 'flex-end', height: 140, gap: Spacing.sm },
  barCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  barVal: { ...Typography.caption, fontWeight: '700', marginBottom: 4 },
  barTrack: {
    width: 24,
    height: 90,
    justifyContent: 'flex-end',
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFill: { width: '100%', borderRadius: 6 },
  barLbl: { ...Typography.caption, fontSize: 10, marginTop: 4 },
});
