-- InningsPro Migration 0002: Authoritative Scoring, Stats & Auth Trigger Functions
-- Run this second in the Supabase SQL Editor.

-- 1. Auto-create profile and player_statistics on new user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.player_statistics (player_id)
  VALUES (NEW.id)
  ON CONFLICT (player_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Helper: Check if user is authorized to score a match
CREATE OR REPLACE FUNCTION public.is_match_scorer(p_match_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.id = p_match_id
      AND (
        m.created_by = p_user_id
        OR m.active_scorer_id = p_user_id
      )
  )
  OR EXISTS (
    SELECT 1 FROM public.match_permissions mp
    WHERE mp.match_id = p_match_id
      AND mp.user_id = p_user_id
  )
  OR EXISTS (
    SELECT 1 FROM public.matches m
    JOIN public.teams t ON t.id IN (m.team_a_id, m.team_b_id)
    WHERE m.id = p_match_id AND t.admin_id = p_user_id
  );
$$;

-- 3. Single-writer scorer lock for safe offline/online scoring
CREATE OR REPLACE FUNCTION public.acquire_scorer_lock(
  p_match_id UUID,
  p_lock_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_match RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_match_scorer(p_match_id, v_user_id) THEN
    RAISE EXCEPTION 'Not authorized to score this match';
  END IF;

  SELECT active_scorer_id, scorer_lock_token, scorer_locked_at
  INTO v_match
  FROM public.matches
  WHERE id = p_match_id
  FOR UPDATE;

  IF v_match.active_scorer_id IS NOT NULL
     AND v_match.active_scorer_id <> v_user_id
     AND v_match.scorer_locked_at > NOW() - INTERVAL '15 minutes' THEN
    RETURN jsonb_build_object(
      'acquired', false,
      'conflict_user_id', v_match.active_scorer_id,
      'locked_at', v_match.scorer_locked_at
    );
  END IF;

  UPDATE public.matches
  SET active_scorer_id = v_user_id,
      scorer_lock_token = p_lock_token,
      scorer_locked_at = NOW()
  WHERE id = p_match_id;

  RETURN jsonb_build_object('acquired', true, 'lock_token', p_lock_token);
END;
$$;

-- 4. Recalculate innings, scorecards, partnerships, and fall of wickets from deliveries
CREATE OR REPLACE FUNCTION public.recalculate_innings_state(p_innings_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_id UUID;
  v_total_runs INTEGER := 0;
  v_total_wickets INTEGER := 0;
  v_legal_balls INTEGER := 0;
  v_overs_dec NUMERIC(5,1) := 0.0;
  v_extras_wide INTEGER := 0;
  v_extras_no_ball INTEGER := 0;
  v_extras_bye INTEGER := 0;
  v_extras_leg_bye INTEGER := 0;
  v_extras_penalty INTEGER := 0;
  v_extras_total INTEGER := 0;
  v_del RECORD;
  v_bat_pos INTEGER := 0;
  v_wicket_num INTEGER := 0;
  v_part_runs INTEGER := 0;
  v_part_balls INTEGER := 0;
  v_b1 UUID := NULL;
  v_b2 UUID := NULL;
  v_b1_runs INTEGER := 0;
  v_b1_balls INTEGER := 0;
  v_b2_runs INTEGER := 0;
  v_b2_balls INTEGER := 0;
  v_running_score INTEGER := 0;
  v_running_legal INTEGER := 0;
BEGIN
  SELECT match_id INTO v_match_id FROM public.innings WHERE id = p_innings_id;
  IF v_match_id IS NULL THEN
    RETURN;
  END IF;

  -- Clear derived tables for this innings
  DELETE FROM public.batting_scorecards WHERE innings_id = p_innings_id;
  DELETE FROM public.bowling_scorecards WHERE innings_id = p_innings_id;
  DELETE FROM public.fall_of_wickets WHERE innings_id = p_innings_id;
  DELETE FROM public.partnerships WHERE innings_id = p_innings_id;
  DELETE FROM public.fielding_events WHERE innings_id = p_innings_id;

  FOR v_del IN
    SELECT * FROM public.deliveries
    WHERE innings_id = p_innings_id AND NOT is_deleted
    ORDER BY sequence_number ASC
  LOOP
    v_total_runs := v_total_runs + v_del.total_runs;
    v_running_score := v_total_runs;

    IF v_del.is_legal_delivery THEN
      v_legal_balls := v_legal_balls + 1;
      v_running_legal := v_legal_balls;
    END IF;

    -- Extras breakdown
    IF v_del.extra_type = 'wide' THEN
      v_extras_wide := v_extras_wide + v_del.runs_extras;
    ELSIF v_del.extra_type = 'no_ball' THEN
      v_extras_no_ball := v_extras_no_ball + v_del.runs_extras;
    ELSIF v_del.extra_type = 'bye' THEN
      v_extras_bye := v_extras_bye + v_del.runs_extras;
    ELSIF v_del.extra_type = 'leg_bye' THEN
      v_extras_leg_bye := v_extras_leg_bye + v_del.runs_extras;
    ELSIF v_del.extra_type = 'penalty' THEN
      v_extras_penalty := v_extras_penalty + v_del.runs_extras;
    END IF;

    -- Ensure striker & non_striker batting scorecard rows exist
    IF NOT EXISTS (SELECT 1 FROM public.batting_scorecards WHERE innings_id = p_innings_id AND player_id = v_del.striker_id) THEN
      v_bat_pos := v_bat_pos + 1;
      INSERT INTO public.batting_scorecards (innings_id, match_id, player_id, batting_position)
      VALUES (p_innings_id, v_match_id, v_del.striker_id, v_bat_pos);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.batting_scorecards WHERE innings_id = p_innings_id AND player_id = v_del.non_striker_id) THEN
      v_bat_pos := v_bat_pos + 1;
      INSERT INTO public.batting_scorecards (innings_id, match_id, player_id, batting_position)
      VALUES (p_innings_id, v_match_id, v_del.non_striker_id, v_bat_pos);
    END IF;

    -- Update striker stats (wides do not count as balls faced by batter)
    UPDATE public.batting_scorecards
    SET runs = runs + v_del.runs_batter,
        balls_faced = balls_faced + CASE WHEN v_del.extra_type <> 'wide' THEN 1 ELSE 0 END,
        fours = fours + CASE WHEN v_del.is_four THEN 1 ELSE 0 END,
        sixes = sixes + CASE WHEN v_del.is_six THEN 1 ELSE 0 END
    WHERE innings_id = p_innings_id AND player_id = v_del.striker_id;

    -- Ensure bowler scorecard row exists
    INSERT INTO public.bowling_scorecards (innings_id, match_id, player_id)
    VALUES (p_innings_id, v_match_id, v_del.bowler_id)
    ON CONFLICT (innings_id, player_id) DO NOTHING;

    -- Update bowler stats (byes/leg_byes/penalties do not count against bowler runs)
    UPDATE public.bowling_scorecards
    SET legal_balls = legal_balls + CASE WHEN v_del.is_legal_delivery THEN 1 ELSE 0 END,
        runs_conceded = runs_conceded + CASE
          WHEN v_del.extra_type IN ('none', 'wide', 'no_ball') THEN v_del.total_runs
          ELSE 0
        END,
        wides = wides + CASE WHEN v_del.extra_type = 'wide' THEN 1 ELSE 0 END,
        no_balls = no_balls + CASE WHEN v_del.extra_type = 'no_ball' THEN 1 ELSE 0 END,
        dot_balls = dot_balls + CASE WHEN v_del.is_legal_delivery AND v_del.total_runs = 0 THEN 1 ELSE 0 END,
        wickets = wickets + CASE
          WHEN v_del.is_wicket AND v_del.dismissal_type IN ('bowled', 'caught', 'lbw', 'stumped', 'hit_wicket')
          THEN 1 ELSE 0
        END
    WHERE innings_id = p_innings_id AND player_id = v_del.bowler_id;

    -- Partnership tracking
    IF v_b1 IS NULL THEN
      v_b1 := LEAST(v_del.striker_id, v_del.non_striker_id);
      v_b2 := GREATEST(v_del.striker_id, v_del.non_striker_id);
    END IF;
    v_part_runs := v_part_runs + v_del.total_runs;
    IF v_del.is_legal_delivery THEN
      v_part_balls := v_part_balls + 1;
    END IF;
    IF v_del.striker_id = v_b1 THEN
      v_b1_runs := v_b1_runs + v_del.runs_batter;
      IF v_del.extra_type <> 'wide' THEN v_b1_balls := v_b1_balls + 1; END IF;
    ELSE
      v_b2_runs := v_b2_runs + v_del.runs_batter;
      IF v_del.extra_type <> 'wide' THEN v_b2_balls := v_b2_balls + 1; END IF;
    END IF;

    -- Wicket handling
    IF v_del.is_wicket AND v_del.dismissed_player_id IS NOT NULL THEN
      IF v_del.dismissal_type <> 'retired_hurt' THEN
        v_total_wickets := v_total_wickets + 1;
        v_wicket_num := v_wicket_num + 1;

        INSERT INTO public.fall_of_wickets (
          innings_id, match_id, wicket_number, runs_at_fall, overs_at_fall, dismissed_player_id, delivery_id
        ) VALUES (
          p_innings_id,
          v_match_id,
          v_wicket_num,
          v_running_score,
          (v_running_legal / 6) + ((v_running_legal % 6) * 0.1),
          v_del.dismissed_player_id,
          v_del.id
        );

        INSERT INTO public.partnerships (
          innings_id, match_id, wicket_number, batter_one_id, batter_two_id,
          runs, balls, batter_one_runs, batter_one_balls, batter_two_runs, batter_two_balls, is_active
        ) VALUES (
          p_innings_id, v_match_id, v_wicket_num, v_b1, v_b2,
          v_part_runs, v_part_balls, v_b1_runs, v_b1_balls, v_b2_runs, v_b2_balls, FALSE
        );

        -- Reset partnership for next pair
        v_b1 := NULL; v_b2 := NULL;
        v_part_runs := 0; v_part_balls := 0;
        v_b1_runs := 0; v_b1_balls := 0;
        v_b2_runs := 0; v_b2_balls := 0;
      END IF;

      UPDATE public.batting_scorecards
      SET is_out = (v_del.dismissal_type <> 'retired_hurt'),
          is_retired_hurt = (v_del.dismissal_type = 'retired_hurt'),
          dismissal_type = v_del.dismissal_type,
          bowler_id = CASE WHEN v_del.dismissal_type IN ('bowled','caught','lbw','stumped','hit_wicket') THEN v_del.bowler_id ELSE NULL END,
          fielder_id = v_del.fielder_id
      WHERE innings_id = p_innings_id AND player_id = v_del.dismissed_player_id;

      IF v_del.fielder_id IS NOT NULL AND v_del.dismissal_type IN ('caught', 'run_out', 'stumped') THEN
        INSERT INTO public.fielding_events (match_id, innings_id, delivery_id, fielder_id, event_type)
        VALUES (
          v_match_id,
          p_innings_id,
          v_del.id,
          v_del.fielder_id,
          CASE v_del.dismissal_type
            WHEN 'caught' THEN 'catch'
            WHEN 'run_out' THEN 'run_out'
            WHEN 'stumped' THEN 'stumping'
          END
        )
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  END LOOP;

  -- Active ongoing partnership
  IF v_b1 IS NOT NULL AND v_b2 IS NOT NULL THEN
    INSERT INTO public.partnerships (
      innings_id, match_id, wicket_number, batter_one_id, batter_two_id,
      runs, balls, batter_one_runs, batter_one_balls, batter_two_runs, batter_two_balls, is_active
    ) VALUES (
      p_innings_id, v_match_id, v_wicket_num + 1, v_b1, v_b2,
      v_part_runs, v_part_balls, v_b1_runs, v_b1_balls, v_b2_runs, v_b2_balls, TRUE
    )
    ON CONFLICT (innings_id, wicket_number) DO UPDATE
    SET runs = EXCLUDED.runs, balls = EXCLUDED.balls,
        batter_one_runs = EXCLUDED.batter_one_runs, batter_one_balls = EXCLUDED.batter_one_balls,
        batter_two_runs = EXCLUDED.batter_two_runs, batter_two_balls = EXCLUDED.batter_two_balls,
        is_active = TRUE;
  END IF;

  -- Compute strike rates and economies
  UPDATE public.batting_scorecards
  SET strike_rate = CASE WHEN balls_faced > 0 THEN ROUND((runs::numeric / balls_faced) * 100, 2) ELSE 0.00 END
  WHERE innings_id = p_innings_id;

  UPDATE public.bowling_scorecards
  SET overs = (legal_balls / 6) + ((legal_balls % 6) * 0.1),
      economy = CASE WHEN legal_balls > 0 THEN ROUND((runs_conceded::numeric / legal_balls) * 6, 2) ELSE 0.00 END
  WHERE innings_id = p_innings_id;

  v_extras_total := v_extras_wide + v_extras_no_ball + v_extras_bye + v_extras_leg_bye + v_extras_penalty;
  v_overs_dec := (v_legal_balls / 6) + ((v_legal_balls % 6) * 0.1);

  UPDATE public.innings
  SET total_runs = v_total_runs,
      total_wickets = v_total_wickets,
      legal_balls = v_legal_balls,
      overs_decimal = v_overs_dec,
      extras_total = v_extras_total,
      extras_wide = v_extras_wide,
      extras_no_ball = v_extras_no_ball,
      extras_bye = v_extras_bye,
      extras_leg_bye = v_extras_leg_bye,
      extras_penalty = v_extras_penalty
  WHERE id = p_innings_id;
END;
$$;

-- 5. Record delivery (Idempotent RPC for online + offline sync)
CREATE OR REPLACE FUNCTION public.record_delivery(
  p_client_event_id UUID,
  p_innings_id UUID,
  p_match_id UUID,
  p_over_number INTEGER,
  p_ball_in_over INTEGER,
  p_legal_ball_number INTEGER,
  p_sequence_number INTEGER,
  p_striker_id UUID,
  p_non_striker_id UUID,
  p_bowler_id UUID,
  p_runs_batter INTEGER,
  p_runs_extras INTEGER,
  p_total_runs INTEGER,
  p_extra_type TEXT,
  p_is_legal_delivery BOOLEAN,
  p_is_four BOOLEAN,
  p_is_six BOOLEAN,
  p_is_free_hit BOOLEAN,
  p_is_wicket BOOLEAN,
  p_dismissal_type TEXT DEFAULT NULL,
  p_dismissed_player_id UUID DEFAULT NULL,
  p_fielder_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_id UUID;
  v_new_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_match_scorer(p_match_id, v_user_id) THEN
    RAISE EXCEPTION 'Not authorized to score this match';
  END IF;

  -- Idempotency check
  SELECT id INTO v_existing_id FROM public.deliveries WHERE client_event_id = p_client_event_id;
  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.deliveries (
    client_event_id, innings_id, match_id, over_number, ball_in_over,
    legal_ball_number, sequence_number, striker_id, non_striker_id, bowler_id,
    runs_batter, runs_extras, total_runs, extra_type, is_legal_delivery,
    is_four, is_six, is_free_hit, is_wicket, dismissal_type,
    dismissed_player_id, fielder_id, created_by
  ) VALUES (
    p_client_event_id, p_innings_id, p_match_id, p_over_number, p_ball_in_over,
    p_legal_ball_number, p_sequence_number, p_striker_id, p_non_striker_id, p_bowler_id,
    p_runs_batter, p_runs_extras, p_total_runs, p_extra_type, p_is_legal_delivery,
    p_is_four, p_is_six, p_is_free_hit, p_is_wicket, p_dismissal_type,
    p_dismissed_player_id, p_fielder_id, v_user_id
  )
  RETURNING id INTO v_new_id;

  PERFORM public.recalculate_innings_state(p_innings_id);
  RETURN v_new_id;
END;
$$;

-- 6. Undo last delivery
CREATE OR REPLACE FUNCTION public.undo_last_delivery(p_innings_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_match_id UUID;
  v_last_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT match_id INTO v_match_id FROM public.innings WHERE id = p_innings_id;
  IF v_match_id IS NULL OR NOT public.is_match_scorer(v_match_id, v_user_id) THEN
    RAISE EXCEPTION 'Not authorized to undo deliveries in this match';
  END IF;

  SELECT id INTO v_last_id
  FROM public.deliveries
  WHERE innings_id = p_innings_id AND NOT is_deleted
  ORDER BY sequence_number DESC
  LIMIT 1;

  IF v_last_id IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE public.deliveries SET is_deleted = TRUE WHERE id = v_last_id;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (v_user_id, 'undo_delivery', 'delivery', v_last_id, jsonb_build_object('innings_id', p_innings_id));

  PERFORM public.recalculate_innings_state(p_innings_id);
  RETURN TRUE;
END;
$$;
