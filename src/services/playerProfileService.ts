import { supabase } from '@/services/supabase';
import { aggregateFromScorecards, AggregatedPlayerStats } from '@/engine/statsCalculator';
import {
  BattingScorecard,
  BowlingScorecard,
  Club,
  FieldingEvent,
  MatchFormat,
  PlayerStatistics,
  Profile,
  Team,
  Tournament,
  WagonWheelShot,
} from '@/types/database';

export type StatsFilterType = 'career' | 'season' | 'tournament' | 'team' | 'format';

export interface PlayerStatsFilter {
  type: StatsFilterType;
  value?: string; // year for season, tournament_id, team_id, or MatchFormat
}

export interface PlayerMatchEntry {
  matchId: string;
  matchDate: string;
  venue: string;
  format: MatchFormat;
  teamAName: string;
  teamBName: string;
  resultSummary: string | null;
  batting?: BattingScorecard;
  bowling?: BowlingScorecard;
}

export const playerProfileService = {
  async getFilteredStats(
    playerId: string,
    filter: PlayerStatsFilter,
  ): Promise<{
    aggregated: AggregatedPlayerStats;
    fielding: { catches: number; runOuts: number; stumpings: number; directHits: number };
    wagonWheelShots: WagonWheelShot[];
  }> {
    let batQuery = supabase
      .from('batting_scorecards')
      .select('*, matches!inner(id, match_date, match_format, tournament_id, team_a_id, team_b_id)')
      .eq('player_id', playerId);

    let bowlQuery = supabase
      .from('bowling_scorecards')
      .select('*, matches!inner(id, match_date, match_format, tournament_id, team_a_id, team_b_id)')
      .eq('player_id', playerId);

    let fieldQuery = supabase
      .from('fielding_events')
      .select('*, matches!inner(id, match_date, match_format, tournament_id, team_a_id, team_b_id)')
      .eq('fielder_id', playerId);

    let wagonQuery = supabase
      .from('wagon_wheel_shots')
      .select('*')
      .eq('batsman_id', playerId)
      .order('created_at', { ascending: false })
      .limit(200);

    if (filter.type === 'format' && filter.value) {
      batQuery = batQuery.eq('matches.match_format', filter.value);
      bowlQuery = bowlQuery.eq('matches.match_format', filter.value);
      fieldQuery = fieldQuery.eq('matches.match_format', filter.value);
    } else if (filter.type === 'tournament' && filter.value) {
      batQuery = batQuery.eq('matches.tournament_id', filter.value);
      bowlQuery = bowlQuery.eq('matches.tournament_id', filter.value);
      fieldQuery = fieldQuery.eq('matches.tournament_id', filter.value);
    } else if (filter.type === 'season' && filter.value) {
      batQuery = batQuery
        .gte('matches.match_date', `${filter.value}-01-01`)
        .lte('matches.match_date', `${filter.value}-12-31`);
      bowlQuery = bowlQuery
        .gte('matches.match_date', `${filter.value}-01-01`)
        .lte('matches.match_date', `${filter.value}-12-31`);
    }

    const [batRes, bowlRes, fieldRes, wagonRes] = await Promise.all([
      batQuery,
      bowlQuery,
      fieldQuery,
      wagonQuery,
    ]);

    const batRows = (batRes.data ?? []) as BattingScorecard[];
    const bowlRows = (bowlRes.data ?? []) as BowlingScorecard[];
    const fieldRows = (fieldRes.data ?? []) as FieldingEvent[];

    const matchSet = new Set<string>();
    batRows.forEach((b) => matchSet.add(b.match_id));
    bowlRows.forEach((bw) => matchSet.add(bw.match_id));
    fieldRows.forEach((f) => matchSet.add(f.match_id));

    const fielding = {
      catches: fieldRows.filter((f) => f.event_type === 'catch').length,
      runOuts: fieldRows.filter((f) => f.event_type === 'run_out').length,
      stumpings: fieldRows.filter((f) => f.event_type === 'stumping').length,
      directHits: fieldRows.filter((f) => f.event_type === 'direct_hit_run_out').length,
    };

    return {
      aggregated: aggregateFromScorecards(batRows, bowlRows, matchSet.size),
      fielding,
      wagonWheelShots: (wagonRes.data ?? []) as WagonWheelShot[],
    };
  },

  async getPlayerMatches(playerId: string): Promise<PlayerMatchEntry[]> {
    const [batRes, bowlRes] = await Promise.all([
      supabase
        .from('batting_scorecards')
        .select('*, matches!inner(id, match_date, venue, match_format, result_summary, team_a:teams!matches_team_a_id_fkey(name), team_b:teams!matches_team_b_id_fkey(name))')
        .eq('player_id', playerId)
        .limit(30),
      supabase
        .from('bowling_scorecards')
        .select('*')
        .eq('player_id', playerId)
        .limit(30),
    ]);

    const bowlByMatch = new Map<string, BowlingScorecard>();
    for (const bw of (bowlRes.data ?? []) as BowlingScorecard[]) {
      bowlByMatch.set(bw.match_id, bw);
    }

    return (batRes.data ?? []).map((row: Record<string, unknown>) => {
      const m = row.matches as Record<string, unknown>;
      const teamA = m.team_a as { name?: string } | null;
      const teamB = m.team_b as { name?: string } | null;
      return {
        matchId: String(m.id),
        matchDate: String(m.match_date),
        venue: String(m.venue),
        format: m.match_format as MatchFormat,
        teamAName: teamA?.name ?? 'Team A',
        teamBName: teamB?.name ?? 'Team B',
        resultSummary: (m.result_summary as string | null) ?? null,
        batting: row as unknown as BattingScorecard,
        bowling: bowlByMatch.get(String(m.id)),
      };
    });
  },

  async getPlayerTeams(playerId: string): Promise<Array<{ team: Team; role: string; status: string }>> {
    const { data, error } = await supabase
      .from('team_members')
      .select('role, status, teams!inner(*)')
      .eq('player_id', playerId)
      .neq('status', 'removed');

    if (error) throw error;
    return (data ?? []).map((row: Record<string, unknown>) => ({
      team: row.teams as Team,
      role: String(row.role),
      status: String(row.status),
    }));
  },

  async getPlayerTournaments(playerId: string): Promise<Tournament[]> {
    const teams = await this.getPlayerTeams(playerId);
    const teamIds = teams.map((t) => t.team.id);
    if (teamIds.length === 0) return [];

    const { data, error } = await supabase
      .from('tournament_teams')
      .select('tournaments!inner(*)')
      .in('team_id', teamIds);

    if (error) throw error;
    const seen = new Set<string>();
    const list: Tournament[] = [];
    for (const row of data ?? []) {
      const t = (row as Record<string, unknown>).tournaments as Tournament;
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        list.push(t);
      }
    }
    return list;
  },

  async getPlayerClubs(playerId: string): Promise<Array<{ club: Club; role: string }>> {
    const { data, error } = await supabase
      .from('club_members')
      .select('role, clubs!inner(*)')
      .eq('player_id', playerId)
      .eq('status', 'active');

    if (error) throw error;
    return (data ?? []).map((row: Record<string, unknown>) => ({
      club: row.clubs as Club,
      role: String(row.role),
    }));
  },

  async searchPlayers(query: string): Promise<Array<{ profile: Profile; stats: PlayerStatistics | null }>> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const { data, error } = await supabase
      .from('profiles')
      .select('*, player_statistics(*)')
      .or(`full_name.ilike.%${trimmed}%,public_id.ilike.%${trimmed}%`)
      .limit(15);

    if (error) throw error;
    return (data ?? []).map((row: Record<string, unknown>) => {
      const statsArr = row.player_statistics as PlayerStatistics[] | PlayerStatistics | null;
      const stats = Array.isArray(statsArr) ? (statsArr[0] ?? null) : statsArr;
      return {
        profile: row as unknown as Profile,
        stats,
      };
    });
  },
};
