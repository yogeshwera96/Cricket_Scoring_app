export type PlayingRole = 'batsman' | 'bowler' | 'all_rounder' | 'wicketkeeper';
export type BattingStyle = 'right_hand' | 'left_hand';
export type BowlingStyle =
  | 'none'
  | 'right_arm_fast'
  | 'right_arm_medium'
  | 'right_arm_off_spin'
  | 'right_arm_leg_spin'
  | 'left_arm_fast'
  | 'left_arm_medium'
  | 'left_arm_orthodox'
  | 'left_arm_chinaman';

export type TeamRole = 'admin' | 'captain' | 'vice_captain' | 'player' | 'scorer';
export type MemberStatus = 'active' | 'pending' | 'invited' | 'removed';

export type MatchFormat = 'T10' | 'T20' | 'ODI' | 'Test' | 'Custom';
export type MatchType = 'friendly' | 'league' | 'knockout' | 'semi_final' | 'final' | 'practice';
export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'abandoned' | 'tied';
export type TournamentType = 'league' | 'knockout' | 'league_knockout';

export type ExtraType = 'none' | 'wide' | 'no_ball' | 'bye' | 'leg_bye' | 'penalty';
export type DismissalType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket'
  | 'hit_ball_twice'
  | 'obstructing_field'
  | 'timed_out'
  | 'retired_out'
  | 'retired_hurt';

export interface Profile {
  id: string;
  public_id: string;
  full_name: string;
  avatar_url: string | null;
  date_of_birth: string | null;
  playing_role: PlayingRole;
  batting_style: BattingStyle;
  bowling_style: BowlingStyle;
  preferred_jersey_number: number | null;
  city: string | null;
  bio: string | null;
  notification_prefs: {
    match_updates: boolean;
    invitations: boolean;
    leaderboards: boolean;
  };
  privacy_prefs: {
    profile_public: boolean;
    show_dob: boolean;
  };
  language_pref: string;
  joined_at: string;
  created_at: string;
  updated_at: string;
}

export interface Club {
  id: string;
  public_id: string;
  name: string;
  logo_url: string | null;
  location: string | null;
  description: string | null;
  admin_id: string;
  created_at: string;
  updated_at: string;
}

export interface Team {
  id: string;
  public_id: string;
  name: string;
  logo_url: string | null;
  description: string | null;
  city: string | null;
  club_id: string | null;
  admin_id: string;
  captain_id: string | null;
  vice_captain_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  player_id: string;
  role: TeamRole;
  status: MemberStatus;
  can_edit_squad: boolean;
  joined_at: string;
  profile?: Profile;
}

export interface Tournament {
  id: string;
  public_id: string;
  name: string;
  logo_url: string | null;
  venue: string | null;
  start_date: string;
  end_date: string;
  overs: number;
  match_format: MatchFormat;
  tournament_type: TournamentType;
  registration_deadline: string | null;
  max_teams: number;
  admin_id: string;
  club_id: string | null;
  winner_team_id: string | null;
  player_of_tournament_id: string | null;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  created_at: string;
  updated_at: string;
}

export interface MatchRules {
  max_overs_per_bowler: number;
  powerplay_overs: number;
  wide_runs: number;
  no_ball_runs: number;
  free_hit_on_no_ball: boolean;
  super_over_enabled: boolean;
}

export interface Match {
  id: string;
  public_id: string;
  team_a_id: string;
  team_b_id: string;
  tournament_id: string | null;
  club_id: string | null;
  venue: string;
  match_date: string;
  start_time: string | null;
  overs: number;
  players_per_side: number;
  match_format: MatchFormat;
  match_type: MatchType;
  rules: MatchRules;
  toss_winner_id: string | null;
  toss_decision: 'bat' | 'bowl' | null;
  status: MatchStatus;
  result_summary: string | null;
  winner_team_id: string | null;
  player_of_match_id: string | null;
  active_scorer_id: string | null;
  scorer_lock_token: string | null;
  scorer_locked_at: string | null;
  is_public: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  team_a?: Team;
  team_b?: Team;
}

export interface Innings {
  id: string;
  match_id: string;
  innings_number: number;
  batting_team_id: string;
  bowling_team_id: string;
  total_runs: number;
  total_wickets: number;
  legal_balls: number;
  overs_decimal: number;
  extras_total: number;
  extras_wide: number;
  extras_no_ball: number;
  extras_bye: number;
  extras_leg_bye: number;
  extras_penalty: number;
  target_runs: number | null;
  is_completed: boolean;
  is_super_over: boolean;
}

export interface Delivery {
  id: string;
  client_event_id: string;
  innings_id: string;
  match_id: string;
  over_number: number;
  ball_in_over: number;
  legal_ball_number: number;
  sequence_number: number;
  striker_id: string;
  non_striker_id: string;
  bowler_id: string;
  runs_batter: number;
  runs_extras: number;
  total_runs: number;
  extra_type: ExtraType;
  is_legal_delivery: boolean;
  is_four: boolean;
  is_six: boolean;
  is_free_hit: boolean;
  is_wicket: boolean;
  dismissal_type: DismissalType | null;
  dismissed_player_id: string | null;
  fielder_id: string | null;
  is_deleted: boolean;
  created_by: string;
  created_at: string;
}

export interface BattingScorecard {
  id: string;
  innings_id: string;
  match_id: string;
  player_id: string;
  batting_position: number;
  runs: number;
  balls_faced: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  is_out: boolean;
  dismissal_type: DismissalType | null;
  bowler_id: string | null;
  fielder_id: string | null;
  dismissal_text: string | null;
  is_retired_hurt: boolean;
}

export interface BowlingScorecard {
  id: string;
  innings_id: string;
  match_id: string;
  player_id: string;
  legal_balls: number;
  overs: number;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  economy: number;
  wides: number;
  no_balls: number;
  dot_balls: number;
}

export interface FieldingEvent {
  id: string;
  match_id: string;
  innings_id: string;
  delivery_id: string;
  fielder_id: string;
  event_type: 'catch' | 'run_out' | 'stumping' | 'direct_hit_run_out';
}

export interface WagonWheelShot {
  id: string;
  client_event_id: string;
  match_id: string;
  innings_id: string;
  delivery_id: string | null;
  batsman_id: string;
  shot_direction: string | null;
  coord_x: number;
  coord_y: number;
  runs: number;
  is_boundary: boolean;
  is_six: boolean;
  shot_type: string | null;
  created_at: string;
}

export interface PlayerStatistics {
  player_id: string;
  matches_played: number;
  innings_batted: number;
  not_outs: number;
  runs_scored: number;
  balls_faced: number;
  highest_score: number;
  highest_score_not_out: boolean;
  batting_average: number;
  batting_strike_rate: number;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  ducks: number;
  innings_bowled: number;
  legal_balls_bowled: number;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  bowling_average: number;
  bowling_economy: number;
  bowling_strike_rate: number;
  best_bowling_wickets: number;
  best_bowling_runs: number;
  dot_balls: number;
  catches: number;
  run_outs: number;
  stumpings: number;
  direct_hit_run_outs: number;
  mvp_awards: number;
}
