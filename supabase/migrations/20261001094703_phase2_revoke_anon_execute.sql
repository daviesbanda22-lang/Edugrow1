/*
# Fix anon EXECUTE revocation and harden get_user_school_ids

1. Revoke EXECUTE from PUBLIC on all helper functions
2. Re-grant EXECUTE to authenticated only
3. Fix get_user_school_ids search_path (preserving uuid[] return type)

## Security
- anon role inherited EXECUTE via PUBLIC grant; revoking from PUBLIC + anon closes this
- get_user_school_ids gets search_path = '' like all other helpers
*/

-- Fix get_user_school_ids search_path (returns uuid[], not SETOF uuid)
CREATE OR REPLACE FUNCTION get_user_school_ids()
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN ARRAY(
    SELECT school_id FROM public.school_memberships
    WHERE user_id = auth.uid() AND status = 'active'
  );
END;
$$;

-- Revoke from PUBLIC (default grant) and anon, then re-grant to authenticated
DO $$ 
DECLARE
  func_sig text;
  func_sigs text[] := ARRAY[
    'is_school_member(uuid)',
    'is_school_admin_or_above(uuid)',
    'is_super_admin()',
    'get_user_role_in_school(uuid)',
    'get_user_school_ids()',
    'handle_new_user()'
  ];
BEGIN
  FOREACH func_sig IN ARRAY func_sigs LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', func_sig);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', func_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', func_sig);
  END LOOP;
END $$;

-- update_updated_at is SECURITY INVOKER, safe for all
REVOKE EXECUTE ON FUNCTION update_updated_at() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION update_updated_at() TO authenticated;
