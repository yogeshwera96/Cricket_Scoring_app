-- InningsPro Migration 0003: Row Level Security (RLS) Policies
-- Run this third in the Supabase SQL Editor.

-- Helper security-definer functions
CREATE OR REPLACE FUNCTION public.is_team_admin(p_team_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teams WHERE id = p_team_id AND admin_id = p_user_id
  )
  OR EXISTS (
    SELECT 1 FROM public.team_members
    WHERE team_id = p_team_id AND player_id = p_user_id AND role = 'admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_club_admin(p_club_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clubs WHERE id = p_club_id AND admin_id = p_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tournament_admin(p_tournament_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tournaments WHERE id = p_tournament_id AND admin_id = p_user_id
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.innings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batting_scorecards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bowling_scorecards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fall_of_wickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partnerships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fielding_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wagon_wheel_shots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "Public profiles are viewable" ON public.profiles
  FOR SELECT USING (
    auth.uid() = id
    OR COALESCE((privacy_prefs->>'profile_public')::boolean, true) = true
  );
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- CLUBS & CLUB MEMBERS
CREATE POLICY "Clubs are viewable by everyone" ON public.clubs FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create clubs" ON public.clubs
  FOR INSERT WITH CHECK (auth.uid() = admin_id);
CREATE POLICY "Club admin can update club" ON public.clubs
  FOR UPDATE USING (auth.uid() = admin_id) WITH CHECK (auth.uid() = admin_id);
CREATE POLICY "Club admin can delete club" ON public.clubs
  FOR DELETE USING (auth.uid() = admin_id);

CREATE POLICY "Club members viewable by everyone" ON public.club_members FOR SELECT USING (true);
CREATE POLICY "Users can request club membership or admin can add" ON public.club_members
  FOR INSERT WITH CHECK (
    (auth.uid() = player_id AND status = 'pending' AND role = 'member')
    OR public.is_club_admin(club_id, auth.uid())
  );
CREATE POLICY "Club admin can manage club members" ON public.club_members
  FOR UPDATE USING (public.is_club_admin(club_id, auth.uid()));
CREATE POLICY "Club admin or self can remove club membership" ON public.club_members
  FOR DELETE USING (public.is_club_admin(club_id, auth.uid()) OR auth.uid() = player_id);

-- TEAMS & TEAM MEMBERS
CREATE POLICY "Teams are viewable by everyone" ON public.teams FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create teams" ON public.teams
  FOR INSERT WITH CHECK (auth.uid() = admin_id);
CREATE POLICY "Team admin can update team" ON public.teams
  FOR UPDATE USING (public.is_team_admin(id, auth.uid()));
CREATE POLICY "Team admin can delete team" ON public.teams
  FOR DELETE USING (auth.uid() = admin_id);

CREATE POLICY "Team members viewable by everyone" ON public.team_members FOR SELECT USING (true);
CREATE POLICY "Team admin can add or user can request" ON public.team_members
  FOR INSERT WITH CHECK (
    public.is_team_admin(team_id, auth.uid())
    OR (auth.uid() = player_id AND status = 'pending' AND role = 'player')
  );
CREATE POLICY "Team admin can update team members" ON public.team_members
  FOR UPDATE USING (public.is_team_admin(team_id, auth.uid()));
CREATE POLICY "Team admin or self can leave team" ON public.team_members
  FOR DELETE USING (public.is_team_admin(team_id, auth.uid()) OR auth.uid() = player_id);

-- TOURNAMENTS & TOURNAMENT TEAMS
CREATE POLICY "Tournaments viewable by everyone" ON public.tournaments FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create tournaments" ON public.tournaments
  FOR INSERT WITH CHECK (auth.uid() = admin_id);
CREATE POLICY "Tournament admin can update tournament" ON public.tournaments
  FOR UPDATE USING (public.is_tournament_admin(id, auth.uid()));
CREATE POLICY "Tournament admin can delete tournament" ON public.tournaments
  FOR DELETE USING (public.is_tournament_admin(id, auth.uid()));

CREATE POLICY "Tournament teams viewable by everyone" ON public.tournament_teams FOR SELECT USING (true);
CREATE POLICY "Tournament or team admin can register team" ON public.tournament_teams
  FOR INSERT WITH CHECK (
    public.is_tournament_admin(tournament_id, auth.uid())
    OR public.is_team_admin(team_id, auth.uid())
  );
CREATE POLICY "Tournament admin can update tournament teams" ON public.tournament_teams
  FOR UPDATE USING (public.is_tournament_admin(tournament_id, auth.uid()));

-- MATCHES & MATCH PLAYERS
CREATE POLICY "Public matches viewable by everyone" ON public.matches
  FOR SELECT USING (
    is_public = true
    OR auth.uid() = created_by
    OR public.is_match_scorer(id, auth.uid())
  );
CREATE POLICY "Authenticated users can create matches" ON public.matches
  FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Authorized scorers can update match" ON public.matches
  FOR UPDATE USING (public.is_match_scorer(id, auth.uid()));

CREATE POLICY "Match players viewable for accessible matches" ON public.match_players
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Match scorers can manage match players" ON public.match_players
  FOR ALL USING (public.is_match_scorer(match_id, auth.uid()));

-- INNINGS, DELIVERIES & DERIVED SCORECARDS
CREATE POLICY "Innings viewable for accessible matches" ON public.innings
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Match scorers can manage innings" ON public.innings
  FOR ALL USING (public.is_match_scorer(match_id, auth.uid()));

CREATE POLICY "Deliveries viewable for accessible matches" ON public.deliveries
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Match scorers can insert deliveries" ON public.deliveries
  FOR INSERT WITH CHECK (public.is_match_scorer(match_id, auth.uid()));

CREATE POLICY "Scorecards viewable by everyone for public matches" ON public.batting_scorecards
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Bowling scorecards viewable for public matches" ON public.bowling_scorecards
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Fall of wickets viewable for public matches" ON public.fall_of_wickets
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Partnerships viewable for public matches" ON public.partnerships
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Fielding events viewable for public matches" ON public.fielding_events
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );

CREATE POLICY "Wagon wheel viewable for public matches" ON public.wagon_wheel_shots
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_id AND (m.is_public OR public.is_match_scorer(m.id, auth.uid())))
  );
CREATE POLICY "Match scorers can insert wagon wheel shots" ON public.wagon_wheel_shots
  FOR INSERT WITH CHECK (public.is_match_scorer(match_id, auth.uid()));

-- AGGREGATE STATISTICS
CREATE POLICY "Player statistics viewable by everyone" ON public.player_statistics FOR SELECT USING (true);
CREATE POLICY "Team statistics viewable by everyone" ON public.team_statistics FOR SELECT USING (true);
CREATE POLICY "Tournament points viewable by everyone" ON public.tournament_points FOR SELECT USING (true);

-- PERMISSIONS, INVITATIONS, NOTIFICATIONS, AUDIT LOGS
CREATE POLICY "Match permissions viewable by involved users" ON public.match_permissions
  FOR SELECT USING (auth.uid() = user_id OR public.is_match_scorer(match_id, auth.uid()));
CREATE POLICY "Match creators/scorers can grant permissions" ON public.match_permissions
  FOR ALL USING (public.is_match_scorer(match_id, auth.uid()));

CREATE POLICY "Users see their own invitations" ON public.invitations
  FOR SELECT USING (auth.uid() = invited_user_id OR auth.uid() = invited_by);
CREATE POLICY "Authenticated users can send invitations" ON public.invitations
  FOR INSERT WITH CHECK (auth.uid() = invited_by);
CREATE POLICY "Invited user can respond to invitation" ON public.invitations
  FOR UPDATE USING (auth.uid() = invited_user_id OR auth.uid() = invited_by);

CREATE POLICY "Users see only their own notifications" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Audit logs viewable by actor" ON public.audit_logs
  FOR SELECT USING (auth.uid() = actor_id);
