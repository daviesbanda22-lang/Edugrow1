/*
# RLS Policies — Part 4: Attendance, Fees, Payments, Receipts

- Attendance: admins full CRUD, teachers can record for their classes, parents can view their children
- Fees: admins manage, parents can view charges for their children
- Payments/Receipts: admins manage, parents can view their children's records
*/

-- ============================================
-- ATTENDANCE_RECORDS policies
-- ============================================
DROP POLICY IF EXISTS "att_select" ON attendance_records;
CREATE POLICY "att_select" ON attendance_records FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM teachers t
        JOIN class_teachers ct ON ct.teacher_id = t.id
        WHERE t.user_id = auth.uid()
        AND ct.class_id = attendance_records.class_id
        AND t.school_id = attendance_records.school_id
      )
      OR EXISTS (
        SELECT 1 FROM student_parents sp
        JOIN parents p ON p.id = sp.parent_id
        WHERE sp.student_id = attendance_records.student_id
        AND p.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "att_insert" ON attendance_records;
CREATE POLICY "att_insert" ON attendance_records FOR INSERT
  TO authenticated
  WITH CHECK (
    is_school_admin_or_above(school_id)
    OR EXISTS (
      SELECT 1 FROM teachers t
      JOIN class_teachers ct ON ct.teacher_id = t.id
      WHERE t.user_id = auth.uid()
      AND ct.class_id = attendance_records.class_id
      AND t.school_id = attendance_records.school_id
    )
  );

DROP POLICY IF EXISTS "att_update" ON attendance_records;
CREATE POLICY "att_update" ON attendance_records FOR UPDATE
  TO authenticated
  USING (
    is_school_admin_or_above(school_id)
    OR EXISTS (
      SELECT 1 FROM teachers t
      JOIN class_teachers ct ON ct.teacher_id = t.id
      WHERE t.user_id = auth.uid()
      AND ct.class_id = attendance_records.class_id
      AND t.school_id = attendance_records.school_id
    )
  )
  WITH CHECK (
    is_school_admin_or_above(school_id)
    OR EXISTS (
      SELECT 1 FROM teachers t
      JOIN class_teachers ct ON ct.teacher_id = t.id
      WHERE t.user_id = auth.uid()
      AND ct.class_id = attendance_records.class_id
      AND t.school_id = attendance_records.school_id
    )
  );

DROP POLICY IF EXISTS "att_delete" ON attendance_records;
CREATE POLICY "att_delete" ON attendance_records FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- FEE_TYPES policies
-- ============================================
DROP POLICY IF EXISTS "ft_select" ON fee_types;
CREATE POLICY "ft_select" ON fee_types FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "ft_insert" ON fee_types;
CREATE POLICY "ft_insert" ON fee_types FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ft_update" ON fee_types;
CREATE POLICY "ft_update" ON fee_types FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ft_delete" ON fee_types;
CREATE POLICY "ft_delete" ON fee_types FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- FEE_STRUCTURES policies
-- ============================================
DROP POLICY IF EXISTS "fs_select" ON fee_structures;
CREATE POLICY "fs_select" ON fee_structures FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "fs_insert" ON fee_structures;
CREATE POLICY "fs_insert" ON fee_structures FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "fs_update" ON fee_structures;
CREATE POLICY "fs_update" ON fee_structures FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "fs_delete" ON fee_structures;
CREATE POLICY "fs_delete" ON fee_structures FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- STUDENT_CHARGES policies
-- ============================================
DROP POLICY IF EXISTS "sc_select" ON student_charges;
CREATE POLICY "sc_select" ON student_charges FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM student_parents sp
        JOIN parents p ON p.id = sp.parent_id
        WHERE sp.student_id = student_charges.student_id
        AND p.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "sc_insert" ON student_charges;
CREATE POLICY "sc_insert" ON student_charges FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "sc_update" ON student_charges;
CREATE POLICY "sc_update" ON student_charges FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "sc_delete" ON student_charges;
CREATE POLICY "sc_delete" ON student_charges FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- PAYMENTS policies
-- ============================================
DROP POLICY IF EXISTS "pay_select" ON payments;
CREATE POLICY "pay_select" ON payments FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM student_parents sp
        JOIN parents p ON p.id = sp.parent_id
        WHERE sp.student_id = payments.student_id
        AND p.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "pay_insert" ON payments;
CREATE POLICY "pay_insert" ON payments FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "pay_update" ON payments;
CREATE POLICY "pay_update" ON payments FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "pay_delete" ON payments;
CREATE POLICY "pay_delete" ON payments FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- RECEIPTS policies
-- ============================================
DROP POLICY IF EXISTS "rec_select" ON receipts;
CREATE POLICY "rec_select" ON receipts FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM payments pay
        JOIN student_parents sp ON sp.student_id = pay.student_id
        JOIN parents p ON p.id = sp.parent_id
        WHERE pay.id = receipts.payment_id
        AND p.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "rec_insert" ON receipts;
CREATE POLICY "rec_insert" ON receipts FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "rec_update" ON receipts;
CREATE POLICY "rec_update" ON receipts FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "rec_delete" ON receipts;
CREATE POLICY "rec_delete" ON receipts FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));
