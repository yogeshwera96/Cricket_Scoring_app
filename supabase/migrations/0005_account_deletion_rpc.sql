-- InningsPro Migration 0005: Self-Service Account Deletion RPC
-- Run this fifth in the Supabase SQL Editor.

CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Delete user from auth.users (cascades to public.profiles)
  DELETE FROM auth.users WHERE id = v_user_id;
END;
$$;
