import { supabase } from '@/services/supabase';
import { calcAllRounderPoints } from '@/engine/statsCalculator';
import { Innings, Match, PlayerStatistics, Profile, Team, Tournament } from '@/types/database';

export interface MatchWithTeams extends Match {
  team_a: Team;
  team_b: Team;
  innings: Innings[];
}

export interface LeaderboardEntry {
  player: Pick<Profile, 'id' | 'public_id' | 'full_name' | 'avatar_url' | 'playing_role'>;
  stats: PlayerStatistics;
  score: number;
}

export interface RecentMatchPerformance {
  matchId: string;
  matchDate: string;
  opponentName: string;
  runs: number;
  balls: number;
  wickets: number;
  runsConceded: number;
}

export const dashboardService = {
  async getMatchesByStatus(status: Match['status'], limit = 10): Promise<MatchWithTeams[]> {
    const { data, error } = await supabase
      .from('matches')
      .select('*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*), innings(*)')
      .eq('status', status)
      .order('match_date', { ascending: status === 'upcoming' })
      .limit(limit);

    if (error) throw error;
    return (data ?? []) as unknown as MatchWithTeams[];
  },

  async getUserMatches(userId: string): Promise<MatchWithTeams[]> {
    // Get teams the user belongs to
    const { data: memberRows } = await supabase
      .from('team_members')
      .select('team_id')
      .eq('player_id', userId)
      .eq('status', 'active');

    const teamIds = (memberRows ?? []).map((r) => r.team_id);

    const { data: playerMatchRows } = await supabase
      .from('match_players')
      .select('match_id')
      .eq('player_id', userId);

    const matchIds = (playerMatchRows ?? []).map((r) => r.match_id);

    let query = supabase
      .from('matches')
      .select('*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*), innings(*)')
      .order('match_date', { ascending: false })
      .limit(50);

    const orParts = [`created_by.eq.${userId}`, `active_scorer_id.eq.${userId}`];
    if (teamIds.length > 0) {
      orParts.push(`team_a_id.in.(${teamIds.join(',')})`);
      orParts.push(`team_b_id.in.(${teamIds.join(',')})`);
    }
    if (matchIds.length > 0) {
      orParts.push(`id.in.(${matchIds.join(',')})`);
    }

    query = query.or(orParts.join(','));
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as MatchWithTeams[];
  },

  async getPlayerStatsWithRank(playerId: string): Promise<{
    stats: PlayerStatistics | null;
    rank: number | null;
  }> {
    const { data: allStats, error } = await supabase
      .from('player_statistics')
      .select('*')
      .order('runs_scored', { ascending: false });

    if (error) throw error;
    const rows = (allStats ?? []) as PlayerStatistics[];
    const idx = rows.findIndex((r) => r.player_id === playerId);
    return {
      stats: idx >= 0 ? rows[idx] : null,
      rank: idx >= 0 ? idx + 1 : null,
    };
  },

  async getRecentFivePerformances(playerId: string): Promise<RecentMatchPerformance[]> {
    const { data: batRows, error } = await supabase
      .from('batting_scorecards')
      .select('match_id, runs, balls_faced, matches(match_date, team_a:teams!matches_team_a_id_fkey(name), team_b:teams!matches_team_b_id_fkey(name))')
      .eq('player_id', playerId)
      .limit(5);

    if (error) throw error;

    const { data: bowlRows } = await supabase
      .from('bowling_scorecards')
      .select('match_id, wickets, runs_conceded')
      .eq('player_id', playerId)
      .limit(10);

    const bowlByMatch = new Map<string, { wickets: number; runsConceded: number }>();
    for (const bw of bowlRows ?? []) {
      bowlByMatch.set(bw.match_id, {
        wickets: bw.wickets,
        runsConceded: bw.runs_conceded,
      });
    }

    return (batRows ?? []).map((row: Record<string, unknown>) => {
      const m = row.matches as Record<string, unknown> | null;
      const teamA = m?.team_a as { name?: string } | null;
      const teamB = m?.team_b as { name?: string } | null;
      const bowl = bowlByMatch.get(String(row.match_id));
      return {
        matchId: String(row.match_id),
        matchDate: String(m?.match_date ?? ''),
        opponentName: `${teamA?.name ?? 'Team A'} vs ${teamB?.name ?? 'Team B'}`,
        runs: Number(row.runs ?? 0),
        balls: Number(row.balls_faced ?? 0),
        wickets: bowl?.wickets ?? 0,
        runsConceded: bowl?.runsConceded ?? 0,
      };
    });
  },

  async getLeaderboards(): Promise<{
    topBatsmen: LeaderboardEntry[];
    topBowlers: LeaderboardEntry[];
    topAllRounders: LeaderboardEntry[];
  }> {
    const { data, error } = await supabase
      .from('player_statistics')
      .select('*, profiles!inner(id, public_id, full_name, avatar_url, playing_role)')
      .limit(50);

    if (error) throw error;

    const entries: LeaderboardEntry[] = (data ?? []).map((row: Record<string, unknown>) => {
      const profile = row.profiles as LeaderboardEntry['player'];
      const stats = row as unknown as PlayerStatistics;
      return {
        player: profile,
        stats,
        score: calcAllRounderPoints(stats),
      };
    });

    const topBatsmen = [...entries]
      .sort((a, b) => b.stats.runs_scored - a.stats.runs_scored)
      .slice(0, 5);

    const topBowlers = [...entries]
      .sort((a, b) => b.stats.wickets - a.stats.wickets)
      .slice(0, 5);

    const topAllRounders = [...entries]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    return { topBatsmen, topBowlers, topAllRounders };
  },

  async getUpcomingTournaments(limit = 5): Promise<Tournament[]> {
    const { data, error } = await supabase
      .from('tournaments')
      .select('*')
      .in('status', ['upcoming', 'ongoing'])
      .order('start_date', { ascending: true })
      .limit(limit);

    if (error) throw error;
    return (data ?? []) as Tournament[];
  },
};
