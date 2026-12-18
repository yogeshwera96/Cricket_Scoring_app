import { supabase } from '@/services/supabase';
import { ComputedDelivery } from '@/engine/scoringEngine';
import {
  Innings,
  Match,
  MatchFormat,
  MatchRules,
  MatchType,
  Profile,
  Team,
  WagonWheelShot,
} from '@/types/database';

export interface CreateMatchInput {
  teamAId: string;
  teamBId: string;
  tournamentId?: string | null;
  venue: string;
  matchDate: string;
  startTime?: string;
  overs: number;
  playersPerSide: number;
  matchFormat: MatchFormat;
  matchType: MatchType;
  rules: MatchRules;
  tossWinnerId: string | null;
  tossDecision: 'bat' | 'bowl' | null;
  createdBy: string;
  teamAPlayerIds: string[];
  teamBPlayerIds: string[];
  teamACaptainId?: string | null;
  teamBCaptainId?: string | null;
  teamAWkId?: string | null;
  teamBWkId?: string | null;
  startImmediately: boolean;
}

export const matchService = {
  async createMatch(input: CreateMatchInput): Promise<{ match: Match; firstInningsId?: string }> {
    const { data: matchData, error: matchErr } = await supabase
      .from('matches')
      .insert({
        team_a_id: input.teamAId,
        team_b_id: input.teamBId,
        tournament_id: input.tournamentId ?? null,
        venue: input.venue,
        match_date: input.matchDate,
        start_time: input.startTime || null,
        overs: input.overs,
        players_per_side: input.playersPerSide,
        match_format: input.matchFormat,
        match_type: input.matchType,
        rules: input.rules,
        toss_winner_id: input.tossWinnerId,
        toss_decision: input.tossDecision,
        status: input.startImmediately ? 'live' : 'upcoming',
        active_scorer_id: input.startImmediately ? input.createdBy : null,
        created_by: input.createdBy,
      })
      .select('*')
      .single();

    if (matchErr) throw matchErr;
    const match = matchData as Match;

    const playerRows = [
      ...input.teamAPlayerIds.map((pid, idx) => ({
        match_id: match.id,
        team_id: input.teamAId,
        player_id: pid,
        is_playing_xi: true,
        is_substitute: false,
        is_captain: pid === input.teamACaptainId,
        is_wicketkeeper: pid === input.teamAWkId,
        batting_order: idx + 1,
      })),
      ...input.teamBPlayerIds.map((pid, idx) => ({
        match_id: match.id,
        team_id: input.teamBId,
        player_id: pid,
        is_playing_xi: true,
        is_substitute: false,
        is_captain: pid === input.teamBCaptainId,
        is_wicketkeeper: pid === input.teamBWkId,
        batting_order: idx + 1,
      })),
    ];

    if (playerRows.length > 0) {
      await supabase.from('match_players').insert(playerRows);
    }

    await supabase.from('match_permissions').upsert(
      {
        match_id: match.id,
        user_id: input.createdBy,
        role: 'admin',
        granted_by: input.createdBy,
      },
      { onConflict: 'match_id,user_id' },
    );

    if (!input.startImmediately) {
      return { match };
    }

    const battingFirstTeamId =
      input.tossWinnerId && input.tossDecision
        ? input.tossDecision === 'bat'
          ? input.tossWinnerId
          : input.tossWinnerId === input.teamAId
            ? input.teamBId
            : input.teamAId
        : input.teamAId;

    const bowlingFirstTeamId =
      battingFirstTeamId === input.teamAId ? input.teamBId : input.teamAId;

    const { data: innData, error: innErr } = await supabase
      .from('innings')
      .insert({
        match_id: match.id,
        innings_number: 1,
        batting_team_id: battingFirstTeamId,
        bowling_team_id: bowlingFirstTeamId,
      })
      .select('*')
      .single();

    if (innErr) throw innErr;
    return { match, firstInningsId: (innData as Innings).id };
  },

  async loadScoringSession(matchId: string): Promise<{
    match: Match & { team_a: Team; team_b: Team };
    innings: Innings[];
    deliveries: Record<string, unknown>[];
    players: Array<{ team_id: string; player_id: string; profile: Profile }>;
  }> {
    const [mRes, iRes, dRes, pRes] = await Promise.all([
      supabase
        .from('matches')
        .select('*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*)')
        .eq('id', matchId)
        .single(),
      supabase
        .from('innings')
        .select('*')
        .eq('match_id', matchId)
        .order('innings_number', { ascending: true }),
      supabase
        .from('deliveries')
        .select('*')
        .eq('match_id', matchId)
        .eq('is_deleted', false)
        .order('sequence_number', { ascending: true }),
      supabase
        .from('match_players')
        .select('team_id, player_id, profile:profiles!match_players_player_id_fkey(*)')
        .eq('match_id', matchId),
    ]);

    if (mRes.error) throw mRes.error;
    return {
      match: mRes.data as unknown as Match & { team_a: Team; team_b: Team },
      innings: (iRes.data ?? []) as Innings[],
      deliveries: (dRes.data ?? []) as Record<string, unknown>[],
      players: (pRes.data ?? []) as unknown as Array<{
        team_id: string;
        player_id: string;
        profile: Profile;
      }>,
    };
  },

  async recordDeliveryRpc(params: {
    inningsId: string;
    matchId: string;
    delivery: ComputedDelivery;
  }): Promise<string> {
    const { delivery } = params;
    const { data, error } = await supabase.rpc('record_delivery', {
      p_client_event_id: delivery.clientEventId,
      p_innings_id: params.inningsId,
      p_match_id: params.matchId,
      p_over_number: delivery.overNumber,
      p_ball_in_over: delivery.ballInOver,
      p_legal_ball_number: delivery.legalBallNumber,
      p_sequence_number: delivery.sequenceNumber,
      p_striker_id: delivery.strikerId,
      p_non_striker_id: delivery.nonStrikerId,
      p_bowler_id: delivery.bowlerId,
      p_runs_batter: delivery.runsBatter,
      p_runs_extras: delivery.runsExtras,
      p_total_runs: delivery.totalRuns,
      p_extra_type: delivery.extraType,
      p_is_legal_delivery: delivery.isLegalDelivery,
      p_is_four: delivery.isFour,
      p_is_six: delivery.isSix,
      p_is_free_hit: delivery.isFreeHit,
      p_is_wicket: delivery.isWicket,
      p_dismissal_type: delivery.dismissalType ?? null,
      p_dismissed_player_id: delivery.dismissedPlayerId ?? null,
      p_fielder_id: delivery.fielderId ?? null,
    });

    if (error) throw error;
    return String(data);
  },

  async undoLastDeliveryRpc(inningsId: string): Promise<boolean> {
    const { data, error } = await supabase.rpc('undo_last_delivery', {
      p_innings_id: inningsId,
    });
    if (error) throw error;
    return Boolean(data);
  },

  async recordWagonWheelShot(params: {
    clientEventId: string;
    matchId: string;
    inningsId: string;
    deliveryId?: string | null;
    batsmanId: string;
    coordX: number;
    coordY: number;
    direction: string;
    runs: number;
    isBoundary: boolean;
    isSix: boolean;
  }): Promise<WagonWheelShot> {
    const { data, error } = await supabase
      .from('wagon_wheel_shots')
      .upsert(
        {
          client_event_id: params.clientEventId,
          match_id: params.matchId,
          innings_id: params.inningsId,
          delivery_id: params.deliveryId ?? null,
          batsman_id: params.batsmanId,
          coord_x: params.coordX,
          coord_y: params.coordY,
          shot_direction: params.direction,
          runs: params.runs,
          is_boundary: params.isBoundary,
          is_six: params.isSix,
        },
        { onConflict: 'client_event_id' },
      )
      .select('*')
      .single();

    if (error) throw error;
    return data as WagonWheelShot;
  },

  async startSecondInnings(params: {
    matchId: string;
    firstInningsId: string;
    battingTeamId: string;
    bowlingTeamId: string;
    targetRuns: number;
  }): Promise<Innings> {
    await supabase
      .from('innings')
      .update({ is_completed: true })
      .eq('id', params.firstInningsId);

    const { data, error } = await supabase
      .from('innings')
      .insert({
        match_id: params.matchId,
        innings_number: 2,
        batting_team_id: params.battingTeamId,
        bowling_team_id: params.bowlingTeamId,
        target_runs: params.targetRuns,
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as Innings;
  },

  async completeMatch(params: {
    matchId: string;
    secondInningsId: string;
    status: 'completed' | 'tied';
    winnerTeamId: string | null;
    resultSummary: string;
    playerOfMatchId?: string | null;
  }) {
    await supabase
      .from('innings')
      .update({ is_completed: true })
      .eq('id', params.secondInningsId);

    const { error } = await supabase
      .from('matches')
      .update({
        status: params.status,
        winner_team_id: params.winnerTeamId,
        result_summary: params.resultSummary,
        player_of_match_id: params.playerOfMatchId ?? null,
      })
      .eq('id', params.matchId);

    if (error) throw error;
  },
};
