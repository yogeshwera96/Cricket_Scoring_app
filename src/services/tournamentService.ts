import { supabase } from '@/services/supabase';
import { MatchWithTeams } from '@/services/dashboardService';
import { generateRoundRobinFixtures, sortPointsTable } from '@/engine/tournamentEngine';
import { MatchFormat, Team, Tournament, TournamentType } from '@/types/database';

export interface TournamentPointsRow {
  id: string;
  tournament_id: string;
  team_id: string;
  group_name: string;
  matches_played: number;
  wins: number;
  losses: number;
  ties: number;
  no_results: number;
  points: number;
  runs_for: number;
  balls_faced: number;
  runs_against: number;
  balls_bowled: number;
  net_run_rate: number;
  points_adjustment: number;
  team?: Team;
}

export const tournamentService = {
  async createTournament(params: {
    name: string;
    venue?: string;
    startDate: string;
    endDate: string;
    overs: number;
    matchFormat: MatchFormat;
    tournamentType: TournamentType;
    maxTeams: number;
    registrationDeadline?: string;
    adminId: string;
    clubId?: string | null;
  }): Promise<Tournament> {
    const { data, error } = await supabase
      .from('tournaments')
      .insert({
        name: params.name,
        venue: params.venue || null,
        start_date: params.startDate,
        end_date: params.endDate,
        overs: params.overs,
        match_format: params.matchFormat,
        tournament_type: params.tournamentType,
        max_teams: params.maxTeams,
        registration_deadline: params.registrationDeadline || null,
        admin_id: params.adminId,
        club_id: params.clubId ?? null,
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as Tournament;
  },

  async getUserTournaments(userId: string): Promise<Tournament[]> {
    const { data, error } = await supabase
      .from('tournaments')
      .select('*')
      .order('start_date', { ascending: false })
      .limit(30);

    if (error) throw error;
    // Show tournaments created by user or all public tournaments
    const all = (data ?? []) as Tournament[];
    return all.sort((a, b) => (a.admin_id === userId ? -1 : b.admin_id === userId ? 1 : 0));
  },

  async getTournamentDetails(tournamentId: string): Promise<{
    tournament: Tournament;
    teams: Array<{ id: string; team: Team; group_name: string; status: string }>;
    pointsTable: TournamentPointsRow[];
    matches: MatchWithTeams[];
  }> {
    const [tRes, ttRes, ptsRes, mRes] = await Promise.all([
      supabase.from('tournaments').select('*').eq('id', tournamentId).single(),
      supabase
        .from('tournament_teams')
        .select('id, group_name, status, team:teams!tournament_teams_team_id_fkey(*)')
        .eq('tournament_id', tournamentId),
      supabase
        .from('tournament_points')
        .select('*, team:teams!tournament_points_team_id_fkey(*)')
        .eq('tournament_id', tournamentId),
      supabase
        .from('matches')
        .select('*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*), innings(*)')
        .eq('tournament_id', tournamentId)
        .order('match_date', { ascending: true }),
    ]);

    if (tRes.error) throw tRes.error;
    const rawPts = (ptsRes.data ?? []) as unknown as TournamentPointsRow[];
    return {
      tournament: tRes.data as Tournament,
      teams: (ttRes.data ?? []) as unknown as Array<{
        id: string;
        team: Team;
        group_name: string;
        status: string;
      }>,
      pointsTable: sortPointsTable(rawPts),
      matches: (mRes.data ?? []) as unknown as MatchWithTeams[],
    };
  },

  async registerTeamByPublicId(tournamentId: string, teamPublicId: string, groupName = 'Group A') {
    const { data: team, error } = await supabase
      .from('teams')
      .select('id')
      .eq('public_id', teamPublicId.trim().toUpperCase())
      .maybeSingle();

    if (error) throw error;
    if (!team) throw new Error(`No team found with ID ${teamPublicId}`);

    const { error: regErr } = await supabase.from('tournament_teams').upsert(
      {
        tournament_id: tournamentId,
        team_id: team.id,
        group_name: groupName,
        status: 'approved',
      },
      { onConflict: 'tournament_id,team_id' },
    );
    if (regErr) throw regErr;

    await supabase.from('tournament_points').upsert(
      {
        tournament_id: tournamentId,
        team_id: team.id,
        group_name: groupName,
      },
      { onConflict: 'tournament_id,team_id' },
    );
  },

  async generateGroupFixtures(params: {
    tournament: Tournament;
    teamIds: string[];
    createdBy: string;
  }) {
    const pairings = generateRoundRobinFixtures(params.teamIds);
    if (pairings.length === 0) {
      throw new Error('At least 2 approved teams are required to generate fixtures');
    }

    const baseDate = new Date(params.tournament.start_date);
    const inserts = pairings.map((p, idx) => {
      const matchDate = new Date(baseDate);
      matchDate.setDate(baseDate.getDate() + Math.floor(idx / 2));
      return {
        team_a_id: p.teamAId,
        team_b_id: p.teamBId,
        tournament_id: params.tournament.id,
        venue: params.tournament.venue || 'Main Ground',
        match_date: matchDate.toISOString().slice(0, 10),
        overs: params.tournament.overs,
        match_format: params.tournament.match_format,
        match_type: 'league',
        created_by: params.createdBy,
      };
    });

    const { error } = await supabase.from('matches').insert(inserts);
    if (error) throw error;
    return inserts.length;
  },
};
