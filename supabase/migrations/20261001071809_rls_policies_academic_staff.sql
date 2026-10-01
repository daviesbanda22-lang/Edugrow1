/*
# RLS Policies — Part 2: Academic Structure & Staff

Policies for academic_years, terms, classes, teachers, class_teachers.
- All school members can read their school's academic data
- Only school admins (or super admins) can modify academic structure
- Teachers can read classes they are assigned to
*/

-- ============================================
-- ACADEMIC_YEARS policies
-- ============================================
DROP POLICY IF EXISTS "ay_select" ON academic_years;
CREATE POLICY "ay_select" ON academic_years FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "ay_insert" ON academic_years;
CREATE POLICY "ay_insert" ON academic_years FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ay_update" ON academic_years;
CREATE POLICY "ay_update" ON academic_years FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ay_delete" ON academic_years;
CREATE POLICY "ay_delete" ON academic_years FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- TERMS policies
-- ============================================
DROP POLICY IF EXISTS "terms_select" ON terms;
CREATE POLICY "terms_select" ON terms FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "terms_insert" ON terms;
CREATE POLICY "terms_insert" ON terms FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "terms_update" ON terms;
CREATE POLICY "terms_update" ON terms FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "terms_delete" ON terms;
CREATE POLICY "terms_delete" ON terms FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- CLASSES policies
-- ============================================
DROP POLICY IF EXISTS "classes_select" ON classes;
CREATE POLICY "classes_select" ON classes FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "classes_insert" ON classes;
CREATE POLICY "classes_insert" ON classes FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "classes_update" ON classes;
CREATE POLICY "classes_update" ON classes FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "classes_delete" ON classes;
CREATE POLICY "classes_delete" ON classes FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- TEACHERS policies
-- ============================================
DROP POLICY IF EXISTS "teachers_select" ON teachers;
CREATE POLICY "teachers_select" ON teachers FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "teachers_insert" ON teachers;
CREATE POLICY "teachers_insert" ON teachers FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "teachers_update" ON teachers;
CREATE POLICY "teachers_update" ON teachers FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "teachers_delete" ON teachers;
CREATE POLICY "teachers_delete" ON teachers FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- CLASS_TEACHERS policies
-- ============================================
DROP POLICY IF EXISTS "ct_select" ON class_teachers;
CREATE POLICY "ct_select" ON class_teachers FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM classes c
      WHERE c.id = class_teachers.class_id
      AND is_school_member(c.school_id)
    )
  );

DROP POLICY IF EXISTS "ct_insert" ON class_teachers;
CREATE POLICY "ct_insert" ON class_teachers FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM classes c
      WHERE c.id = class_teachers.class_id
      AND is_school_admin_or_above(c.school_id)
    )
  );

DROP POLICY IF EXISTS "ct_update" ON class_teachers;
CREATE POLICY "ct_update" ON class_teachers FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM classes c
      WHERE c.id = class_teachers.class_id
      AND is_school_admin_or_above(c.school_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM classes c
      WHERE c.id = class_teachers.class_id
      AND is_school_admin_or_above(c.school_id)
    )
  );

DROP POLICY IF EXISTS "ct_delete" ON class_teachers;
CREATE POLICY "ct_delete" ON class_teachers FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM classes c
      WHERE c.id = class_teachers.class_id
      AND is_school_admin_or_above(c.school_id)
    )
  );
