/*
# Phase 2 Security Hardening

1. Fix mutable search_path on all SECURITY DEFINER functions
2. Revoke EXECUTE from anon on helper functions (they are used internally by RLS policies, not called via RPC)
3. handle_new_user trigger function also hardened

## Changes
- SET search_path = '' on all 5 functions
- REVOKE EXECUTE ON FUNCTION from anon for is_school_member, is_school_admin_or_above, get_user_role_in_school
- handle_new_user is a trigger function (not callable via RPC) but we harden search_path anyway

## Security
- Eliminates function_search_path_mutable warnings
- Prevents anonymous users from calling SECURITY DEFINER helper functions directly via PostgREST /rpc/ endpoint
*/

-- Fix search_path on update_updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Fix search_path on is_school_member
CREATE OR REPLACE FUNCTION is_school_member(p_school_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.school_memberships
    WHERE school_id = p_school_id
      AND user_id = auth.uid()
      AND status = 'active'
  );
END;
$$;

-- Fix search_path on is_school_admin_or_above
CREATE OR REPLACE FUNCTION is_school_admin_or_above(p_school_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_super_admin = true
  ) OR EXISTS (
    SELECT 1 FROM public.school_memberships
    WHERE school_id = p_school_id
      AND user_id = auth.uid()
      AND role IN ('school_admin', 'super_admin')
      AND status = 'active'
  );
END;
$$;

-- Fix search_path on is_super_admin
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_super_admin = true
  );
END;
$$;

-- Fix search_path on get_user_role_in_school
CREATE OR REPLACE FUNCTION get_user_role_in_school(p_school_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_super_admin = true) THEN
    RETURN 'super_admin';
  END IF;
  SELECT role INTO v_role FROM public.school_memberships
  WHERE school_id = p_school_id AND user_id = auth.uid() AND status = 'active';
  RETURN v_role;
END;
$$;

-- Fix search_path on handle_new_user
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, first_name, last_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'last_name', '')
  );
  RETURN NEW;
END;
$$;

-- Revoke anon EXECUTE on SECURITY DEFINER helper functions
REVOKE EXECUTE ON FUNCTION is_school_member(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION is_school_admin_or_above(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION get_user_role_in_school(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION is_super_admin() FROM anon;
REVOKE EXECUTE ON FUNCTION handle_new_user() FROM anon;
