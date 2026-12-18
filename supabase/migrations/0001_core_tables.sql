-- InningsPro Migration 0001: Core Tables, Constraints & Indexes
-- Run this first in the Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper: Generate human-readable public IDs (e.g., PLY-A1B2C3)
CREATE OR REPLACE FUNCTION public.generate_public_id(prefix TEXT)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result TEXT := '';
  i INTEGER;
BEGIN
  FOR i IN 1..6 LOOP
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN prefix || '-' || result;
END;
$$;

-- Helper: Auto-update updated_at column
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  public_id TEXT UNIQUE NOT NULL DEFAULT public.generate_public_id('PLY'),
  full_name TEXT NOT NULL DEFAULT 'Cricket Player',
  avatar_url TEXT,
  date_of_birth DATE,
  playing_role TEXT NOT NULL DEFAULT 'all_rounder'
    CHECK (playing_role IN ('batsman', 'bowler', 'all_rounder', 'wicketkeeper')),
  batting_style TEXT NOT NULL DEFAULT 'right_hand'
    CHECK (batting_style IN ('right_hand', 'left_hand')),
  bowling_style TEXT NOT NULL DEFAULT 'none'
    CHECK (bowling_style IN (
      'none', 'right_arm_fast', 'right_arm_medium', 'right_arm_off_spin',
      'right_arm_leg_spin', 'left_arm_fast', 'left_arm_medium',
      'left_arm_orthodox', 'left_arm_chinaman'
    )),
  preferred_jersey_number INTEGER CHECK (preferred_jersey_number >= 0 AND preferred_jersey_number <= 999),
  city TEXT,
  bio TEXT,
  notification_prefs JSONB NOT NULL DEFAULT '{"match_updates": true, "invitations": true, "leaderboards": true}'::jsonb,
  privacy_prefs JSONB NOT NULL DEFAULT '{"profile_public": true, "show_dob": false}'::jsonb,
  language_pref TEXT NOT NULL DEFAULT 'en',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. CLUBS
CREATE TABLE IF NOT EXISTS public.clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id TEXT UNIQUE NOT NULL DEFAULT public.generate_public_id('CLB'),
  name TEXT NOT NULL,
  logo_url TEXT,
  location TEXT,
  description TEXT,
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_clubs_updated_at
  BEFORE UPDATE ON public.clubs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. CLUB MEMBERS
CREATE TABLE IF NOT EXISTS public.club_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'manager', 'member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'removed')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (club_id, player_id)
);

-- 4. TEAMS
CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id TEXT UNIQUE NOT NULL DEFAULT public.generate_public_id('TM'),
  name TEXT NOT NULL,
  logo_url TEXT,
  description TEXT,
  city TEXT,
  club_id UUID REFERENCES public.clubs(id) ON DELETE SET NULL,
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  captain_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  vice_captain_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. TEAM MEMBERS
CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'player'
    CHECK (role IN ('admin', 'captain', 'vice_captain', 'player', 'scorer')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'pending', 'invited', 'removed')),
  can_edit_squad BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, player_id)
);

-- 6. TOURNAMENTS
CREATE TABLE IF NOT EXISTS public.tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id TEXT UNIQUE NOT NULL DEFAULT public.generate_public_id('TRN'),
  name TEXT NOT NULL,
  logo_url TEXT,
  venue TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  overs INTEGER NOT NULL DEFAULT 20 CHECK (overs > 0 AND overs <= 90),
  match_format TEXT NOT NULL DEFAULT 'T20'
    CHECK (match_format IN ('T10', 'T20', 'ODI', 'Test', 'Custom')),
  tournament_type TEXT NOT NULL DEFAULT 'league'
    CHECK (tournament_type IN ('league', 'knockout', 'league_knockout')),
  registration_deadline DATE,
  max_teams INTEGER NOT NULL DEFAULT 16 CHECK (max_teams >= 2),
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  club_id UUID REFERENCES public.clubs(id) ON DELETE SET NULL,
  winner_team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  player_of_tournament_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'upcoming'
    CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. TOURNAMENT TEAMS
CREATE TABLE IF NOT EXISTS public.tournament_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL DEFAULT 'Group A',
  status TEXT NOT NULL DEFAULT 'approved'
    CHECK (status IN ('registered', 'approved', 'rejected')),
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tournament_id, team_id)
);

-- 8. MATCHES
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id TEXT UNIQUE NOT NULL DEFAULT public.generate_public_id('MTH'),
  team_a_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  team_b_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL,
  club_id UUID REFERENCES public.clubs(id) ON DELETE SET NULL,
  venue TEXT NOT NULL,
  match_date DATE NOT NULL,
  start_time TEXT,
  overs INTEGER NOT NULL DEFAULT 20 CHECK (overs > 0 AND overs <= 90),
  players_per_side INTEGER NOT NULL DEFAULT 11 CHECK (players_per_side >= 2 AND players_per_side <= 15),
  match_format TEXT NOT NULL DEFAULT 'T20'
    CHECK (match_format IN ('T10', 'T20', 'ODI', 'Test', 'Custom')),
  match_type TEXT NOT NULL DEFAULT 'friendly'
    CHECK (match_type IN ('friendly', 'league', 'knockout', 'semi_final', 'final', 'practice')),
  rules JSONB NOT NULL DEFAULT '{
    "max_overs_per_bowler": 4,
    "powerplay_overs": 6,
    "wide_runs": 1,
    "no_ball_runs": 1,
    "free_hit_on_no_ball": true,
    "super_over_enabled": true
  }'::jsonb,
  toss_winner_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  toss_decision TEXT CHECK (toss_decision IN ('bat', 'bowl')),
  status TEXT NOT NULL DEFAULT 'upcoming'
    CHECK (status IN ('upcoming', 'live', 'completed', 'abandoned', 'tied')),
  result_summary TEXT,
  winner_team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  player_of_match_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  active_scorer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  scorer_lock_token TEXT,
  scorer_locked_at TIMESTAMPTZ,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (team_a_id <> team_b_id)
);

CREATE TRIGGER trg_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. MATCH PLAYERS
CREATE TABLE IF NOT EXISTS public.match_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_playing_xi BOOLEAN NOT NULL DEFAULT TRUE,
  is_substitute BOOLEAN NOT NULL DEFAULT FALSE,
  is_captain BOOLEAN NOT NULL DEFAULT FALSE,
  is_wicketkeeper BOOLEAN NOT NULL DEFAULT FALSE,
  batting_order INTEGER,
  UNIQUE (match_id, player_id)
);

-- 10. INNINGS
CREATE TABLE IF NOT EXISTS public.innings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_number INTEGER NOT NULL CHECK (innings_number >= 1 AND innings_number <= 6),
  batting_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  bowling_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  total_runs INTEGER NOT NULL DEFAULT 0,
  total_wickets INTEGER NOT NULL DEFAULT 0,
  legal_balls INTEGER NOT NULL DEFAULT 0,
  overs_decimal NUMERIC(5,1) NOT NULL DEFAULT 0.0,
  extras_total INTEGER NOT NULL DEFAULT 0,
  extras_wide INTEGER NOT NULL DEFAULT 0,
  extras_no_ball INTEGER NOT NULL DEFAULT 0,
  extras_bye INTEGER NOT NULL DEFAULT 0,
  extras_leg_bye INTEGER NOT NULL DEFAULT 0,
  extras_penalty INTEGER NOT NULL DEFAULT 0,
  target_runs INTEGER,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  is_super_over BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, innings_number)
);

CREATE TRIGGER trg_innings_updated_at
  BEFORE UPDATE ON public.innings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. DELIVERIES (Source of truth for all scoring)
CREATE TABLE IF NOT EXISTS public.deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_event_id UUID UNIQUE NOT NULL,
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  over_number INTEGER NOT NULL CHECK (over_number >= 0),
  ball_in_over INTEGER NOT NULL CHECK (ball_in_over >= 1),
  legal_ball_number INTEGER NOT NULL CHECK (legal_ball_number >= 0),
  sequence_number INTEGER NOT NULL CHECK (sequence_number >= 1),
  striker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  non_striker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  bowler_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  runs_batter INTEGER NOT NULL DEFAULT 0 CHECK (runs_batter >= 0),
  runs_extras INTEGER NOT NULL DEFAULT 0 CHECK (runs_extras >= 0),
  total_runs INTEGER NOT NULL DEFAULT 0 CHECK (total_runs >= 0),
  extra_type TEXT NOT NULL DEFAULT 'none'
    CHECK (extra_type IN ('none', 'wide', 'no_ball', 'bye', 'leg_bye', 'penalty')),
  is_legal_delivery BOOLEAN NOT NULL DEFAULT TRUE,
  is_four BOOLEAN NOT NULL DEFAULT FALSE,
  is_six BOOLEAN NOT NULL DEFAULT FALSE,
  is_free_hit BOOLEAN NOT NULL DEFAULT FALSE,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  dismissal_type TEXT CHECK (dismissal_type IN (
    'bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket',
    'hit_ball_twice', 'obstructing_field', 'timed_out', 'retired_out', 'retired_hurt'
  )),
  dismissed_player_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  fielder_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (innings_id, sequence_number)
);

-- 12. BATTING SCORECARDS (Derived from deliveries)
CREATE TABLE IF NOT EXISTS public.batting_scorecards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  batting_position INTEGER NOT NULL DEFAULT 1,
  runs INTEGER NOT NULL DEFAULT 0,
  balls_faced INTEGER NOT NULL DEFAULT 0,
  fours INTEGER NOT NULL DEFAULT 0,
  sixes INTEGER NOT NULL DEFAULT 0,
  strike_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  is_out BOOLEAN NOT NULL DEFAULT FALSE,
  dismissal_type TEXT,
  bowler_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  fielder_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  dismissal_text TEXT,
  is_retired_hurt BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (innings_id, player_id)
);

-- 13. BOWLING SCORECARDS (Derived from deliveries)
CREATE TABLE IF NOT EXISTS public.bowling_scorecards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  legal_balls INTEGER NOT NULL DEFAULT 0,
  overs NUMERIC(5,1) NOT NULL DEFAULT 0.0,
  maidens INTEGER NOT NULL DEFAULT 0,
  runs_conceded INTEGER NOT NULL DEFAULT 0,
  wickets INTEGER NOT NULL DEFAULT 0,
  economy NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  wides INTEGER NOT NULL DEFAULT 0,
  no_balls INTEGER NOT NULL DEFAULT 0,
  dot_balls INTEGER NOT NULL DEFAULT 0,
  UNIQUE (innings_id, player_id)
);

-- 14. FALL OF WICKETS
CREATE TABLE IF NOT EXISTS public.fall_of_wickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  wicket_number INTEGER NOT NULL,
  runs_at_fall INTEGER NOT NULL,
  overs_at_fall NUMERIC(5,1) NOT NULL,
  dismissed_player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delivery_id UUID NOT NULL REFERENCES public.deliveries(id) ON DELETE CASCADE,
  UNIQUE (innings_id, wicket_number)
);

-- 15. PARTNERSHIPS
CREATE TABLE IF NOT EXISTS public.partnerships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  wicket_number INTEGER NOT NULL,
  batter_one_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  batter_two_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  runs INTEGER NOT NULL DEFAULT 0,
  balls INTEGER NOT NULL DEFAULT 0,
  batter_one_runs INTEGER NOT NULL DEFAULT 0,
  batter_one_balls INTEGER NOT NULL DEFAULT 0,
  batter_two_runs INTEGER NOT NULL DEFAULT 0,
  batter_two_balls INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (innings_id, wicket_number)
);

-- 16. FIELDING EVENTS
CREATE TABLE IF NOT EXISTS public.fielding_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  delivery_id UUID NOT NULL REFERENCES public.deliveries(id) ON DELETE CASCADE,
  fielder_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('catch', 'run_out', 'stumping', 'direct_hit_run_out')),
  UNIQUE (delivery_id, fielder_id, event_type)
);

-- 17. WAGON WHEEL SHOTS
CREATE TABLE IF NOT EXISTS public.wagon_wheel_shots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_event_id UUID UNIQUE NOT NULL,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  delivery_id UUID REFERENCES public.deliveries(id) ON DELETE CASCADE,
  batsman_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shot_direction TEXT,
  coord_x NUMERIC(6,4) NOT NULL CHECK (coord_x >= 0 AND coord_x <= 1),
  coord_y NUMERIC(6,4) NOT NULL CHECK (coord_y >= 0 AND coord_y <= 1),
  runs INTEGER NOT NULL DEFAULT 0,
  is_boundary BOOLEAN NOT NULL DEFAULT FALSE,
  is_six BOOLEAN NOT NULL DEFAULT FALSE,
  shot_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. PLAYER STATISTICS (Career aggregates)
CREATE TABLE IF NOT EXISTS public.player_statistics (
  player_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  matches_played INTEGER NOT NULL DEFAULT 0,
  innings_batted INTEGER NOT NULL DEFAULT 0,
  not_outs INTEGER NOT NULL DEFAULT 0,
  runs_scored INTEGER NOT NULL DEFAULT 0,
  balls_faced INTEGER NOT NULL DEFAULT 0,
  highest_score INTEGER NOT NULL DEFAULT 0,
  highest_score_not_out BOOLEAN NOT NULL DEFAULT FALSE,
  batting_average NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  batting_strike_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  fours INTEGER NOT NULL DEFAULT 0,
  sixes INTEGER NOT NULL DEFAULT 0,
  fifties INTEGER NOT NULL DEFAULT 0,
  hundreds INTEGER NOT NULL DEFAULT 0,
  ducks INTEGER NOT NULL DEFAULT 0,
  innings_bowled INTEGER NOT NULL DEFAULT 0,
  legal_balls_bowled INTEGER NOT NULL DEFAULT 0,
  maidens INTEGER NOT NULL DEFAULT 0,
  runs_conceded INTEGER NOT NULL DEFAULT 0,
  wickets INTEGER NOT NULL DEFAULT 0,
  bowling_average NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  bowling_economy NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  bowling_strike_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  best_bowling_wickets INTEGER NOT NULL DEFAULT 0,
  best_bowling_runs INTEGER NOT NULL DEFAULT 0,
  dot_balls INTEGER NOT NULL DEFAULT 0,
  catches INTEGER NOT NULL DEFAULT 0,
  run_outs INTEGER NOT NULL DEFAULT 0,
  stumpings INTEGER NOT NULL DEFAULT 0,
  direct_hit_run_outs INTEGER NOT NULL DEFAULT 0,
  mvp_awards INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. TEAM STATISTICS
CREATE TABLE IF NOT EXISTS public.team_statistics (
  team_id UUID PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  matches_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  ties INTEGER NOT NULL DEFAULT 0,
  no_results INTEGER NOT NULL DEFAULT 0,
  win_percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  total_runs_scored INTEGER NOT NULL DEFAULT 0,
  highest_team_total INTEGER NOT NULL DEFAULT 0,
  lowest_team_total INTEGER NOT NULL DEFAULT 0,
  total_wickets_taken INTEGER NOT NULL DEFAULT 0,
  successful_chases INTEGER NOT NULL DEFAULT 0,
  successful_defences INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. TOURNAMENT POINTS
CREATE TABLE IF NOT EXISTS public.tournament_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL DEFAULT 'Group A',
  matches_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  ties INTEGER NOT NULL DEFAULT 0,
  no_results INTEGER NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  runs_for INTEGER NOT NULL DEFAULT 0,
  balls_faced INTEGER NOT NULL DEFAULT 0,
  runs_against INTEGER NOT NULL DEFAULT 0,
  balls_bowled INTEGER NOT NULL DEFAULT 0,
  net_run_rate NUMERIC(7,4) NOT NULL DEFAULT 0.0000,
  points_adjustment INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tournament_id, team_id)
);

-- 21. MATCH PERMISSIONS
CREATE TABLE IF NOT EXISTS public.match_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'scorer' CHECK (role IN ('admin', 'scorer')),
  granted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, user_id)
);

-- 22. INVITATIONS
CREATE TABLE IF NOT EXISTS public.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('team', 'club', 'tournament', 'match_scorer')),
  target_id UUID NOT NULL,
  invited_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'player',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ
);

-- 23. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  reference_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_profiles_public_id ON public.profiles(public_id);
CREATE INDEX IF NOT EXISTS idx_teams_public_id ON public.teams(public_id);
CREATE INDEX IF NOT EXISTS idx_teams_club_id ON public.teams(club_id);
CREATE INDEX IF NOT EXISTS idx_team_members_player ON public.team_members(player_id, status);
CREATE INDEX IF NOT EXISTS idx_clubs_public_id ON public.clubs(public_id);
CREATE INDEX IF NOT EXISTS idx_tournaments_public_id ON public.tournaments(public_id);
CREATE INDEX IF NOT EXISTS idx_matches_status_date ON public.matches(status, match_date DESC);
CREATE INDEX IF NOT EXISTS idx_matches_teams ON public.matches(team_a_id, team_b_id);
CREATE INDEX IF NOT EXISTS idx_matches_tournament ON public.matches(tournament_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_innings_seq ON public.deliveries(innings_id, sequence_number) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_deliveries_match ON public.deliveries(match_id) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_batting_scorecards_player ON public.batting_scorecards(player_id);
CREATE INDEX IF NOT EXISTS idx_bowling_scorecards_player ON public.bowling_scorecards(player_id);
CREATE INDEX IF NOT EXISTS idx_wagon_wheel_match_batter ON public.wagon_wheel_shots(match_id, batsman_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
