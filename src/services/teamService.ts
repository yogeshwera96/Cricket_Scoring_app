import { supabase } from '@/services/supabase';
import { MatchWithTeams } from '@/services/dashboardService';
import { Profile, Team, TeamMember, TeamRole } from '@/types/database';

export interface TeamStatsSummary {
  matchesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
  noResults: number;
  winPercentage: number;
  totalRuns: number;
  highestTotal: number;
  lowestTotal: number;
  totalWickets: number;
  successfulChases: number;
  successfulDefences: number;
}

export const teamService = {
  async uploadLogo(folder: 'teams' | 'clubs' | 'tournaments', localUri: string): Promise<string> {
    const response = await fetch(localUri);
    const arrayBuffer = await response.arrayBuffer();
    const filePath = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
    const { error } = await supabase.storage
      .from('logos')
      .upload(filePath, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('logos').getPublicUrl(filePath);
    return data.publicUrl;
  },

  async createTeam(params: {
    name: string;
    city?: string;
    description?: string;
    logoUrl?: string | null;
    adminId: string;
    clubId?: string | null;
  }): Promise<Team> {
    const { data, error } = await supabase
      .from('teams')
      .insert({
        name: params.name,
        city: params.city || null,
        description: params.description || null,
        logo_url: params.logoUrl ?? null,
        admin_id: params.adminId,
        club_id: params.clubId ?? null,
      })
      .select('*')
      .single();

    if (error) throw error;
    const team = data as Team;

    await supabase.from('team_members').insert({
      team_id: team.id,
      player_id: params.adminId,
      role: 'admin',
      status: 'active',
      can_edit_squad: true,
    });

    return team;
  },

  async getUserTeams(userId: string): Promise<Array<{ team: Team; role: TeamRole; status: string }>> {
    const { data, error } = await supabase
      .from('team_members')
      .select('role, status, teams!inner(*)')
      .eq('player_id', userId)
      .neq('status', 'removed');

    if (error) throw error;
    return (data ?? []).map((row: Record<string, unknown>) => ({
      team: row.teams as Team,
      role: row.role as TeamRole,
      status: String(row.status),
    }));
  },

  async searchTeams(query: string): Promise<Team[]> {
    const q = query.trim();
    if (!q) {
      const { data } = await supabase.from('teams').select('*').order('created_at', { ascending: false }).limit(20);
      return (data ?? []) as Team[];
    }
    const { data, error } = await supabase
      .from('teams')
      .select('*')
      .or(`name.ilike.%${q}%,public_id.ilike.%${q}%,city.ilike.%${q}%`)
      .limit(20);
    if (error) throw error;
    return (data ?? []) as Team[];
  },

  async requestJoinByTeamPublicId(publicId: string, playerId: string): Promise<Team> {
    const { data: team, error } = await supabase
      .from('teams')
      .select('*')
      .eq('public_id', publicId.trim().toUpperCase())
      .maybeSingle();

    if (error) throw error;
    if (!team) throw new Error(`No team found with ID ${publicId}`);

    const { error: joinError } = await supabase.from('team_members').upsert(
      {
        team_id: team.id,
        player_id: playerId,
        role: 'player',
        status: 'pending',
      },
      { onConflict: 'team_id,player_id' },
    );

    if (joinError) throw joinError;
    return team as Team;
  },

  async getTeamDashboardData(teamId: string): Promise<{
    team: Team;
    members: Array<TeamMember & { profile: Profile }>;
    matches: MatchWithTeams[];
    stats: TeamStatsSummary;
  }> {
    const [teamRes, membersRes, matchesRes] = await Promise.all([
      supabase.from('teams').select('*').eq('id', teamId).single(),
      supabase
        .from('team_members')
        .select('*, profile:profiles!team_members_player_id_fkey(*)')
        .eq('team_id', teamId)
        .neq('status', 'removed')
        .order('joined_at', { ascending: true }),
      supabase
        .from('matches')
        .select('*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*), innings(*)')
        .or(`team_a_id.eq.${teamId},team_b_id.eq.${teamId}`)
        .order('match_date', { ascending: false })
        .limit(40),
    ]);

    if (teamRes.error) throw teamRes.error;
    const team = teamRes.data as Team;
    const members = (membersRes.data ?? []) as unknown as Array<TeamMember & { profile: Profile }>;
    const matches = (matchesRes.data ?? []) as unknown as MatchWithTeams[];

    // Compute real statistics from completed/tied/abandoned matches
    let wins = 0;
    let losses = 0;
    let ties = 0;
    let noResults = 0;
    let totalRuns = 0;
    let highestTotal = 0;
    let lowestTotal = Number.MAX_SAFE_INTEGER;
    let totalWickets = 0;
    let successfulChases = 0;
    let successfulDefences = 0;

    const finished = matches.filter((m) => m.status !== 'upcoming' && m.status !== 'live');
    for (const m of finished) {
      if (m.status === 'abandoned') noResults += 1;
      else if (m.status === 'tied') ties += 1;
      else if (m.winner_team_id === teamId) wins += 1;
      else if (m.winner_team_id) losses += 1;

      const batInn = m.innings?.find((i) => i.batting_team_id === teamId);
      const bowlInn = m.innings?.find((i) => i.bowling_team_id === teamId);

      if (batInn) {
        totalRuns += batInn.total_runs;
        if (batInn.total_runs > highestTotal) highestTotal = batInn.total_runs;
        if (batInn.total_runs < lowestTotal) lowestTotal = batInn.total_runs;
        if (m.winner_team_id === teamId) {
          if (batInn.innings_number === 2) successfulChases += 1;
          else if (batInn.innings_number === 1) successfulDefences += 1;
        }
      }
      if (bowlInn) {
        totalWickets += bowlInn.total_wickets;
      }
    }

    const played = finished.length;
    const winPercentage = played > 0 ? Number(((wins / played) * 100).toFixed(1)) : 0;

    return {
      team,
      members,
      matches,
      stats: {
        matchesPlayed: played,
        wins,
        losses,
        ties,
        noResults,
        winPercentage,
        totalRuns,
        highestTotal,
        lowestTotal: lowestTotal === Number.MAX_SAFE_INTEGER ? 0 : lowestTotal,
        totalWickets,
        successfulChases,
        successfulDefences,
      },
    };
  },

  async addPlayerByPublicId(teamId: string, playerPublicId: string, role: TeamRole = 'player') {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('id')
      .eq('public_id', playerPublicId.trim().toUpperCase())
      .maybeSingle();

    if (error) throw error;
    if (!profile) throw new Error(`No player found with ID ${playerPublicId}`);

    const { error: upsertErr } = await supabase.from('team_members').upsert(
      {
        team_id: teamId,
        player_id: profile.id,
        role,
        status: 'active',
      },
      { onConflict: 'team_id,player_id' },
    );
    if (upsertErr) throw upsertErr;
  },

  async updateMemberStatus(memberId: string, status: 'active' | 'removed') {
    const { error } = await supabase.from('team_members').update({ status }).eq('id', memberId);
    if (error) throw error;
  },

  async updateMemberRole(teamId: string, memberId: string, playerId: string, role: TeamRole) {
    const { error } = await supabase.from('team_members').update({ role }).eq('id', memberId);
    if (error) throw error;

    if (role === 'captain') {
      await supabase.from('teams').update({ captain_id: playerId }).eq('id', teamId);
    } else if (role === 'vice_captain') {
      await supabase.from('teams').update({ vice_captain_id: playerId }).eq('id', teamId);
    }
  },

  async transferOwnership(teamId: string, currentAdminId: string, newAdminId: string) {
    const { error } = await supabase.from('teams').update({ admin_id: newAdminId }).eq('id', teamId);
    if (error) throw error;
    await supabase
      .from('team_members')
      .update({ role: 'admin', can_edit_squad: true })
      .eq('team_id', teamId)
      .eq('player_id', newAdminId);
    await supabase
      .from('team_members')
      .update({ role: 'player' })
      .eq('team_id', teamId)
      .eq('player_id', currentAdminId);
  },

  async getUserInvitations(userId: string) {
    const { data, error } = await supabase
      .from('invitations')
      .select('*')
      .eq('invited_user_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  },

  async respondToInvitation(invitationId: string, accept: boolean, userId: string, targetId: string, type: string) {
    const { error } = await supabase
      .from('invitations')
      .update({
        status: accept ? 'accepted' : 'rejected',
        responded_at: new Date().toISOString(),
      })
      .eq('id', invitationId);
    if (error) throw error;

    if (accept && type === 'team') {
      await supabase.from('team_members').upsert(
        {
          team_id: targetId,
          player_id: userId,
          role: 'player',
          status: 'active',
        },
        { onConflict: 'team_id,player_id' },
      );
    }
  },
};
