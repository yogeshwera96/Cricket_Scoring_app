import { supabase } from '@/services/supabase';
import { MatchWithTeams } from '@/services/dashboardService';
import { Club, Profile, Team, Tournament } from '@/types/database';

export const clubService = {
  async createClub(params: {
    name: string;
    location?: string;
    description?: string;
    logoUrl?: string | null;
    adminId: string;
  }): Promise<Club> {
    const { data, error } = await supabase
      .from('clubs')
      .insert({
        name: params.name,
        location: params.location || null,
        description: params.description || null,
        logo_url: params.logoUrl ?? null,
        admin_id: params.adminId,
      })
      .select('*')
      .single();

    if (error) throw error;
    const club = data as Club;

    await supabase.from('club_members').insert({
      club_id: club.id,
      player_id: params.adminId,
      role: 'admin',
      status: 'active',
    });

    return club;
  },

  async getUserClubs(userId: string): Promise<Array<{ club: Club; role: string }>> {
    const { data, error } = await supabase
      .from('club_members')
      .select('role, clubs!inner(*)')
      .eq('player_id', userId)
      .eq('status', 'active');

    if (error) throw error;
    return (data ?? []).map((row: Record<string, unknown>) => ({
      club: row.clubs as Club,
      role: String(row.role),
    }));
  },

  async getClubDetails(clubId: string): Promise<{
    club: Club;
    teams: Team[];
    members: Array<{ id: string; role: string; profile: Profile }>;
    matches: MatchWithTeams[];
    tournaments: Tournament[];
  }> {
    const [clubRes, teamsRes, membersRes, matchesRes, tournRes] = await Promise.all([
      supabase.from('clubs').select('*').eq('id', clubId).single(),
      supabase.from('teams').select('*').eq('club_id', clubId),
      supabase
        .from('club_members')
        .select('id, role, profile:profiles!club_members_player_id_fkey(*)')
        .eq('club_id', clubId)
        .eq('status', 'active'),
      supabase
        .from('matches')
        .select('*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*), innings(*)')
        .eq('club_id', clubId)
        .order('match_date', { ascending: false })
        .limit(25),
      supabase.from('tournaments').select('*').eq('club_id', clubId),
    ]);

    if (clubRes.error) throw clubRes.error;
    return {
      club: clubRes.data as Club,
      teams: (teamsRes.data ?? []) as Team[],
      members: (membersRes.data ?? []) as unknown as Array<{ id: string; role: string; profile: Profile }>,
      matches: (matchesRes.data ?? []) as unknown as MatchWithTeams[],
      tournaments: (tournRes.data ?? []) as Tournament[],
    };
  },

  async attachTeamToClub(clubId: string, teamPublicId: string) {
    const { data: team, error } = await supabase
      .from('teams')
      .select('id')
      .eq('public_id', teamPublicId.trim().toUpperCase())
      .maybeSingle();
    if (error) throw error;
    if (!team) throw new Error(`No team found with ID ${teamPublicId}`);

    const { error: updErr } = await supabase
      .from('teams')
      .update({ club_id: clubId })
      .eq('id', team.id);
    if (updErr) throw updErr;
  },
};
