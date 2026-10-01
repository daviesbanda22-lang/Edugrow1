/*
# RLS Policies — Part 3: Students, Parents, Enrollments

- School admins/teachers can see all students in their school
- Parents can only see their own linked children
- Student_parents: parents see their own links, admins see all for their school
- Enrollments: school members can read, admins can modify
*/

-- ============================================
-- STUDENTS policies
-- ============================================
DROP POLICY IF EXISTS "students_select" ON students;
CREATE POLICY "students_select" ON students FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM teachers t
        JOIN class_teachers ct ON ct.teacher_id = t.id
        JOIN student_enrollments se ON se.class_id = ct.class_id
        WHERE t.user_id = auth.uid()
        AND se.student_id = students.id
        AND t.school_id = students.school_id
      )
      OR EXISTS (
        SELECT 1 FROM student_parents sp
        JOIN parents p ON p.id = sp.parent_id
        WHERE sp.student_id = students.id
        AND p.user_id = auth.uid()
        AND p.school_id = students.school_id
      )
    )
  );

DROP POLICY IF EXISTS "students_insert" ON students;
CREATE POLICY "students_insert" ON students FOR INSERT
  TO authenticated
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "students_update" ON students;
CREATE POLICY "students_update" ON students FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "students_delete" ON students;
CREATE POLICY "students_delete" ON students FOR DELETE
  TO authenticated
  USING (is_school_admin_or_above(school_id));

-- ============================================
-- PARENTS policies
-- ============================================
DROP POLICY IF EXISTS "parents_select" ON parents;
CREATE POLICY "parents_select" ON parents FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "parents_insert" ON parents;
CREATE POLICY "parents_insert" ON parents FOR INSERT
  TO authenticated
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "parents_update" ON parents;
CREATE POLICY "parents_update" ON parents FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "parents_delete" ON parents;
CREATE POLICY "parents_delete" ON parents FOR DELETE
  TO authenticated
  USING (is_school_admin_or_above(school_id));

-- ============================================
-- STUDENT_PARENTS policies
-- ============================================
DROP POLICY IF EXISTS "sp_select" ON student_parents;
CREATE POLICY "sp_select" ON student_parents FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM students s
      WHERE s.id = student_parents.student_id
      AND is_school_member(s.school_id)
      AND (
        is_school_admin_or_above(s.school_id)
        OR EXISTS (
          SELECT 1 FROM parents p
          WHERE p.id = student_parents.parent_id
          AND p.user_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "sp_insert" ON student_parents;
CREATE POLICY "sp_insert" ON student_parents FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students s
      WHERE s.id = student_parents.student_id
      AND is_school_admin_or_above(s.school_id)
    )
  );

DROP POLICY IF EXISTS "sp_update" ON student_parents;
CREATE POLICY "sp_update" ON student_parents FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM students s
      WHERE s.id = student_parents.student_id
      AND is_school_admin_or_above(s.school_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students s
      WHERE s.id = student_parents.student_id
      AND is_school_admin_or_above(s.school_id)
    )
  );

DROP POLICY IF EXISTS "sp_delete" ON student_parents;
CREATE POLICY "sp_delete" ON student_parents FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM students s
      WHERE s.id = student_parents.student_id
      AND is_school_admin_or_above(s.school_id)
    )
  );

-- ============================================
-- STUDENT_ENROLLMENTS policies
-- ============================================
DROP POLICY IF EXISTS "se_select" ON student_enrollments;
CREATE POLICY "se_select" ON student_enrollments FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "se_insert" ON student_enrollments;
CREATE POLICY "se_insert" ON student_enrollments FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "se_update" ON student_enrollments;
CREATE POLICY "se_update" ON student_enrollments FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "se_delete" ON student_enrollments;
CREATE POLICY "se_delete" ON student_enrollments FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));
