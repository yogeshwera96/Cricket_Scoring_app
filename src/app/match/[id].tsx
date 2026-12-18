import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { WagonWheelSvg } from '@/components/WagonWheelSvg';
import { OptionItem, OptionSelector } from '@/components/ui/OptionSelector';
import { supabase } from '@/services/supabase';
import { useThemeColors } from '@/store/useThemeStore';
import {
  BattingScorecard,
  BowlingScorecard,
  Innings,
  Match,
  Profile,
  Team,
  WagonWheelShot,
} from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

interface FullMatchData extends Match {
  team_a: Team;
  team_b: Team;
  innings: Innings[];
}

interface BattingRow extends BattingScorecard {
  profiles?: Pick<Profile, 'full_name'>;
}

interface BowlingRow extends BowlingScorecard {
  profiles?: Pick<Profile, 'full_name'>;
}

interface FowRow {
  id: string;
  innings_id: string;
  wicket_number: number;
  runs_at_fall: number;
  overs_at_fall: number;
  profiles?: Pick<Profile, 'full_name'>;
}

interface PartnershipRow {
  id: string;
  innings_id: string;
  wicket_number: number;
  runs: number;
  balls: number;
  is_active: boolean;
}

const WAGON_FILTERS: OptionItem<'all' | 'boundaries' | 'sixes' | 'running'>[] = [
  { label: 'All', value: 'all' },
  { label: '4s', value: 'boundaries' },
  { label: '6s', value: 'sixes' },
  { label: 'Running', value: 'running' },
];

export default function MatchDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const [match, setMatch] = useState<FullMatchData | null>(null);
  const [batting, setBatting] = useState<BattingRow[]>([]);
  const [bowling, setBowling] = useState<BowlingRow[]>([]);
  const [fows, setFows] = useState<FowRow[]>([]);
  const [partnerships, setPartnerships] = useState<PartnershipRow[]>([]);
  const [shots, setShots] = useState<WagonWheelShot[]>([]);
  const [overRuns, setOverRuns] = useState<Array<{ over: number; runs: number }>>([]);
  const [wagonFilter, setWagonFilter] = useState<'all' | 'boundaries' | 'sixes' | 'running'>('all');
  const [loading, setLoading] = useState(true);

  const loadMatch = useCallback(async () => {
    if (!id) return;
    try {
      const [matchRes, batRes, bowlRes, fowRes, partRes, wagonRes, delRes] = await Promise.all([
        supabase
          .from('matches')
          .select('*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*), innings(*)')
          .eq('id', id)
          .single(),
        supabase
          .from('batting_scorecards')
          .select('*, profiles:profiles!batting_scorecards_player_id_fkey(full_name)')
          .eq('match_id', id)
          .order('batting_position', { ascending: true }),
        supabase
          .from('bowling_scorecards')
          .select('*, profiles:profiles!bowling_scorecards_player_id_fkey(full_name)')
          .eq('match_id', id),
        supabase
          .from('fall_of_wickets')
          .select('*, profiles:profiles!fall_of_wickets_dismissed_player_id_fkey(full_name)')
          .eq('match_id', id)
          .order('wicket_number', { ascending: true }),
        supabase
          .from('partnerships')
          .select('*')
          .eq('match_id', id)
          .order('wicket_number', { ascending: true }),
        supabase.from('wagon_wheel_shots').select('*').eq('match_id', id),
        supabase
          .from('deliveries')
          .select('over_number, total_runs')
          .eq('match_id', id)
          .eq('is_deleted', false),
      ]);

      if (matchRes.data) setMatch(matchRes.data as unknown as FullMatchData);
      setBatting((batRes.data ?? []) as unknown as BattingRow[]);
      setBowling((bowlRes.data ?? []) as unknown as BowlingRow[]);
      setFows((fowRes.data ?? []) as unknown as FowRow[]);
      setPartnerships((partRes.data ?? []) as unknown as PartnershipRow[]);
      setShots((wagonRes.data ?? []) as WagonWheelShot[]);

      const overMap = new Map<number, number>();
      for (const d of delRes.data ?? []) {
        const ov = Number(d.over_number) + 1;
        overMap.set(ov, (overMap.get(ov) ?? 0) + Number(d.total_runs));
      }
      setOverRuns(
        Array.from(overMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([over, runs]) => ({ over, runs })),
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadMatch();
    if (!id) return;

    const channel = supabase
      .channel(`match_${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'innings', filter: `match_id=eq.${id}` }, loadMatch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'batting_scorecards', filter: `match_id=eq.${id}` }, loadMatch)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, loadMatch]);

  const handleShare = async () => {
    if (!match) return;
    const url = Linking.createURL(`/match/${match.id}`);
    await Share.share({
      message: `${match.team_a?.name} vs ${match.team_b?.name} (${match.public_id})\n${match.result_summary || match.status.toUpperCase()}\n${url}`,
    });
  };

  if (loading && !match) {
    return (
      <ScreenContainer contentContainerStyle={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </ScreenContainer>
    );
  }

  if (!match) {
    return (
      <ScreenContainer contentContainerStyle={styles.center}>
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>Match not found.</Text>
        <Button title="Go Back" onPress={() => router.back()} />
      </ScreenContainer>
    );
  }

  const maxOverRun = Math.max(1, ...overRuns.map((o) => o.runs));

  return (
    <ScreenContainer contentContainerStyle={styles.scrollContent} edges={['top', 'bottom']}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerMeta, { color: colors.primary }]}>{match.public_id}</Text>
        <Pressable onPress={handleShare} hitSlop={8}>
          <Ionicons name="share-social-outline" size={22} color={colors.primary} />
        </Pressable>
      </View>

      <Card style={styles.card}>
        <Text style={[styles.title, { color: colors.text }]}>
          {match.team_a?.name} vs {match.team_b?.name}
        </Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          {match.match_format} • {match.overs} Overs • {match.venue}
        </Text>
        <Text style={[styles.status, { color: colors.primary }]}>
          {match.status.toUpperCase()}
          {match.result_summary ? ` — ${match.result_summary}` : ''}
        </Text>
        {match.status === 'live' ? (
          <Button
            title="Open Live Scorer"
            onPress={() => router.push({ pathname: '/match/score/[id]', params: { id: match.id } })}
            style={{ marginTop: Spacing.sm }}
          />
        ) : null}
      </Card>

      {match.innings?.map((inn) => {
        const innBat = batting.filter((b) => b.innings_id === inn.id);
        const innBowl = bowling.filter((bw) => bw.innings_id === inn.id);
        const innFow = fows.filter((f) => f.innings_id === inn.id);
        const innPart = partnerships.filter((p) => p.innings_id === inn.id);
        const teamName =
          inn.batting_team_id === match.team_a_id ? match.team_a?.name : match.team_b?.name;

        return (
          <Card key={inn.id} style={styles.card}>
            <View style={styles.innHeader}>
              <Text style={[styles.innTitle, { color: colors.text }]}>
                {teamName} ({inn.innings_number === 1 ? '1st' : '2nd'} Innings)
              </Text>
              <Text style={[styles.innScore, { color: colors.primary }]}>
                {inn.total_runs}/{inn.total_wickets} ({inn.overs_decimal} ov)
              </Text>
            </View>

            <Text style={[styles.extrasLine, { color: colors.textSecondary }]}>
              Extras: {inn.extras_total} (wd {inn.extras_wide}, nb {inn.extras_no_ball}, b{' '}
              {inn.extras_bye}, lb {inn.extras_leg_bye}, pen {inn.extras_penalty})
            </Text>

            <Text style={[styles.tableHeader, { color: colors.textMuted }]}>
              BATTING (R / B / 4s / 6s / SR)
            </Text>
            {innBat.map((b) => (
              <View key={b.id} style={[styles.statRow, { borderBottomColor: colors.divider }]}>
                <Text style={[styles.playerCol, { color: colors.text }]} numberOfLines={1}>
                  {b.profiles?.full_name ?? 'Batter'}
                  {!b.is_out ? '*' : ''}
                </Text>
                <Text style={[styles.numCol, { color: colors.text }]}>
                  {b.runs} ({b.balls_faced}) • {b.fours}/{b.sixes} • {b.strike_rate}
                </Text>
              </View>
            ))}

            <Text style={[styles.tableHeader, { color: colors.textMuted, marginTop: Spacing.md }]}>
              BOWLING (O-M-R-W-Econ)
            </Text>
            {innBowl.map((bw) => (
              <View key={bw.id} style={[styles.statRow, { borderBottomColor: colors.divider }]}>
                <Text style={[styles.playerCol, { color: colors.text }]} numberOfLines={1}>
                  {bw.profiles?.full_name ?? 'Bowler'}
                </Text>
                <Text style={[styles.numCol, { color: colors.text }]}>
                  {bw.overs}-{bw.maidens}-{bw.runs_conceded}-{bw.wickets} ({bw.economy})
                </Text>
              </View>
            ))}

            {innFow.length > 0 ? (
              <>
                <Text style={[styles.tableHeader, { color: colors.textMuted, marginTop: Spacing.md }]}>
                  FALL OF WICKETS
                </Text>
                <Text style={[styles.fowText, { color: colors.textSecondary }]}>
                  {innFow
                    .map(
                      (f) =>
                        `${f.wicket_number}-${f.runs_at_fall} (${f.profiles?.full_name ?? 'Batter'}, ${f.overs_at_fall} ov)`,
                    )
                    .join('  •  ')}
                </Text>
              </>
            ) : null}

            {innPart.length > 0 ? (
              <>
                <Text style={[styles.tableHeader, { color: colors.textMuted, marginTop: Spacing.md }]}>
                  PARTNERSHIPS
                </Text>
                {innPart.map((p) => (
                  <Text key={p.id} style={[styles.fowText, { color: colors.textSecondary }]}>
                    Wicket {p.wicket_number}: {p.runs} runs ({p.balls} balls)
                  </Text>
                ))}
              </>
            ) : null}
          </Card>
        );
      })}

      {/* Manhattan Chart */}
      {overRuns.length > 0 ? (
        <Card style={styles.card}>
          <Text style={[styles.innTitle, { color: colors.text, marginBottom: Spacing.sm }]}>
            Manhattan (Runs Per Over)
          </Text>
          <View style={styles.manhattanRow}>
            {overRuns.map((o) => {
              const pct = Math.max(10, Math.round((o.runs / maxOverRun) * 100));
              return (
                <View key={o.over} style={styles.barCol}>
                  <Text style={[styles.barVal, { color: colors.text }]}>{o.runs}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { height: `${pct}%`, backgroundColor: colors.primary },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLbl, { color: colors.textMuted }]}>{o.over}</Text>
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      {/* Wagon Wheel */}
      <Card style={styles.card}>
        <Text style={[styles.innTitle, { color: colors.text, marginBottom: Spacing.sm }]}>
          Match Wagon Wheel
        </Text>
        <OptionSelector
          options={WAGON_FILTERS}
          value={wagonFilter}
          onChange={setWagonFilter}
        />
        <WagonWheelSvg shots={shots} filter={wagonFilter} size={240} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  scrollContent: { padding: Spacing.lg },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  headerMeta: { ...Typography.caption, fontWeight: '700' },
  card: { marginBottom: Spacing.md },
  title: { ...Typography.h3, marginBottom: 4 },
  sub: { ...Typography.caption, marginBottom: Spacing.xs },
  status: { ...Typography.caption, fontWeight: '700' },
  innHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  innTitle: { ...Typography.subtitle, flex: 1 },
  innScore: { ...Typography.h3 },
  extrasLine: { ...Typography.caption, marginBottom: Spacing.sm },
  tableHeader: { ...Typography.label, marginBottom: 6 },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  playerCol: { ...Typography.body, flex: 1, marginRight: Spacing.sm },
  numCol: { ...Typography.caption, fontWeight: '600' },
  fowText: { ...Typography.caption, lineHeight: 18 },
  emptyText: { ...Typography.body, marginBottom: Spacing.md },
  manhattanRow: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 6 },
  barCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  barVal: { fontSize: 10, fontWeight: '700', marginBottom: 2 },
  barTrack: { width: '80%', height: 80, justifyContent: 'flex-end' },
  barFill: { width: '100%', borderRadius: 4 },
  barLbl: { fontSize: 10, marginTop: 2 },
});
