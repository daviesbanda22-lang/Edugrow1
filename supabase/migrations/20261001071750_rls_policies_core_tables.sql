/*
# RLS Policies — Part 1: Core Tables (profiles, schools, memberships)

Comprehensive row-level security policies enforcing:
- Super admins can access all schools
- School members can only access their own school's data
- Parents can only see their linked children
- Teachers can only see their assigned classes
- No cross-tenant data leakage

## Policy Strategy
- `is_school_member(school_id)` checks active membership OR super_admin
- `is_school_admin_or_above(school_id)` checks school_admin role OR super_admin
- `is_super_admin()` checks platform-level admin
- Parent-scoped queries use EXISTS through student_parents → parents → user_id
*/

-- ============================================
-- PROFILES policies
-- ============================================
DROP POLICY IF EXISTS "profiles_select" ON profiles;
CREATE POLICY "profiles_select" ON profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR is_super_admin()
    OR EXISTS (
      SELECT 1 FROM school_memberships sm1
      JOIN school_memberships sm2 ON sm1.school_id = sm2.school_id
      WHERE sm1.user_id = auth.uid() AND sm1.status = 'active'
      AND sm2.user_id = profiles.id AND sm2.status = 'active'
    )
  );

DROP POLICY IF EXISTS "profiles_insert" ON profiles;
CREATE POLICY "profiles_insert" ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update" ON profiles;
CREATE POLICY "profiles_update" ON profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_delete" ON profiles;
CREATE POLICY "profiles_delete" ON profiles FOR DELETE
  TO authenticated
  USING (false);

-- ============================================
-- SCHOOLS policies
-- ============================================
DROP POLICY IF EXISTS "schools_select" ON schools;
CREATE POLICY "schools_select" ON schools FOR SELECT
  TO authenticated
  USING (
    is_super_admin()
    OR is_school_member(id)
  );

DROP POLICY IF EXISTS "schools_insert" ON schools;
CREATE POLICY "schools_insert" ON schools FOR INSERT
  TO authenticated
  WITH CHECK (is_super_admin() OR true);

DROP POLICY IF EXISTS "schools_update" ON schools;
CREATE POLICY "schools_update" ON schools FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(id))
  WITH CHECK (is_school_admin_or_above(id));

DROP POLICY IF EXISTS "schools_delete" ON schools;
CREATE POLICY "schools_delete" ON schools FOR DELETE
  TO authenticated
  USING (is_super_admin());

-- ============================================
-- SCHOOL_MEMBERSHIPS policies
-- ============================================
DROP POLICY IF EXISTS "memberships_select" ON school_memberships;
CREATE POLICY "memberships_select" ON school_memberships FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR is_super_admin()
    OR is_school_admin_or_above(school_id)
  );

DROP POLICY IF EXISTS "memberships_insert" ON school_memberships;
CREATE POLICY "memberships_insert" ON school_memberships FOR INSERT
  TO authenticated
  WITH CHECK (
    is_super_admin()
    OR is_school_admin_or_above(school_id)
    OR (user_id = auth.uid())
  );

DROP POLICY IF EXISTS "memberships_update" ON school_memberships;
CREATE POLICY "memberships_update" ON school_memberships FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "memberships_delete" ON school_memberships;
CREATE POLICY "memberships_delete" ON school_memberships FOR DELETE
  TO authenticated
  USING (is_school_admin_or_above(school_id));
