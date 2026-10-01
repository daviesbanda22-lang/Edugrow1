/*
# RLS Policies — Part 5: Assessments, Reports, Announcements, Events, Notifications, Audit, Subscriptions

- Assessments: admins + assigned teachers can manage, parents can view their children's
- Report cards: same pattern
- Announcements/Events: all school members can read, admins can manage
- Notifications: users can only see their own
- Audit logs: insert-only via app, admins can read their school's logs, super admins see all
- Subscription plans: everyone can read, only super admins can manage
- School subscriptions: school admins can read their own, super admins manage all
*/

-- ============================================
-- DEVELOPMENT_AREAS policies
-- ============================================
DROP POLICY IF EXISTS "da_select" ON development_areas;
CREATE POLICY "da_select" ON development_areas FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "da_insert" ON development_areas;
CREATE POLICY "da_insert" ON development_areas FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "da_update" ON development_areas;
CREATE POLICY "da_update" ON development_areas FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "da_delete" ON development_areas;
CREATE POLICY "da_delete" ON development_areas FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- ASSESSMENT_CRITERIA policies
-- ============================================
DROP POLICY IF EXISTS "ac_select" ON assessment_criteria;
CREATE POLICY "ac_select" ON assessment_criteria FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "ac_insert" ON assessment_criteria;
CREATE POLICY "ac_insert" ON assessment_criteria FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ac_update" ON assessment_criteria;
CREATE POLICY "ac_update" ON assessment_criteria FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ac_delete" ON assessment_criteria;
CREATE POLICY "ac_delete" ON assessment_criteria FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- STUDENT_ASSESSMENTS policies
-- ============================================
DROP POLICY IF EXISTS "sa_select" ON student_assessments;
CREATE POLICY "sa_select" ON student_assessments FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM teachers t
        JOIN class_teachers ct ON ct.teacher_id = t.id
        WHERE t.user_id = auth.uid()
        AND ct.class_id = student_assessments.class_id
        AND t.school_id = student_assessments.school_id
      )
      OR EXISTS (
        SELECT 1 FROM student_parents sp
        JOIN parents p ON p.id = sp.parent_id
        WHERE sp.student_id = student_assessments.student_id
        AND p.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "sa_insert" ON student_assessments;
CREATE POLICY "sa_insert" ON student_assessments FOR INSERT
  TO authenticated
  WITH CHECK (
    is_school_admin_or_above(school_id)
    OR EXISTS (
      SELECT 1 FROM teachers t
      JOIN class_teachers ct ON ct.teacher_id = t.id
      WHERE t.user_id = auth.uid()
      AND ct.class_id = student_assessments.class_id
      AND t.school_id = student_assessments.school_id
    )
  );

DROP POLICY IF EXISTS "sa_update" ON student_assessments;
CREATE POLICY "sa_update" ON student_assessments FOR UPDATE
  TO authenticated
  USING (
    is_school_admin_or_above(school_id)
    OR EXISTS (
      SELECT 1 FROM teachers t
      JOIN class_teachers ct ON ct.teacher_id = t.id
      WHERE t.user_id = auth.uid()
      AND ct.class_id = student_assessments.class_id
      AND t.school_id = student_assessments.school_id
    )
  )
  WITH CHECK (
    is_school_admin_or_above(school_id)
    OR EXISTS (
      SELECT 1 FROM teachers t
      JOIN class_teachers ct ON ct.teacher_id = t.id
      WHERE t.user_id = auth.uid()
      AND ct.class_id = student_assessments.class_id
      AND t.school_id = student_assessments.school_id
    )
  );

DROP POLICY IF EXISTS "sa_delete" ON student_assessments;
CREATE POLICY "sa_delete" ON student_assessments FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- REPORT_CARDS policies
-- ============================================
DROP POLICY IF EXISTS "rc_select" ON report_cards;
CREATE POLICY "rc_select" ON report_cards FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM teachers t
        JOIN class_teachers ct ON ct.teacher_id = t.id
        WHERE t.user_id = auth.uid()
        AND ct.class_id = report_cards.class_id
        AND t.school_id = report_cards.school_id
      )
      OR (
        status = 'published'
        AND EXISTS (
          SELECT 1 FROM student_parents sp
          JOIN parents p ON p.id = sp.parent_id
          WHERE sp.student_id = report_cards.student_id
          AND p.user_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "rc_insert" ON report_cards;
CREATE POLICY "rc_insert" ON report_cards FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "rc_update" ON report_cards;
CREATE POLICY "rc_update" ON report_cards FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "rc_delete" ON report_cards;
CREATE POLICY "rc_delete" ON report_cards FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- ANNOUNCEMENTS policies
-- ============================================
DROP POLICY IF EXISTS "ann_select" ON announcements;
CREATE POLICY "ann_select" ON announcements FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (is_school_admin_or_above(school_id) OR is_published = true)
  );

DROP POLICY IF EXISTS "ann_insert" ON announcements;
CREATE POLICY "ann_insert" ON announcements FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ann_update" ON announcements;
CREATE POLICY "ann_update" ON announcements FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ann_delete" ON announcements;
CREATE POLICY "ann_delete" ON announcements FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- EVENTS policies
-- ============================================
DROP POLICY IF EXISTS "ev_select" ON events;
CREATE POLICY "ev_select" ON events FOR SELECT
  TO authenticated USING (is_school_member(school_id));

DROP POLICY IF EXISTS "ev_insert" ON events;
CREATE POLICY "ev_insert" ON events FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ev_update" ON events;
CREATE POLICY "ev_update" ON events FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ev_delete" ON events;
CREATE POLICY "ev_delete" ON events FOR DELETE
  TO authenticated USING (is_school_admin_or_above(school_id));

-- ============================================
-- NOTIFICATIONS policies
-- ============================================
DROP POLICY IF EXISTS "notif_select" ON notifications;
CREATE POLICY "notif_select" ON notifications FOR SELECT
  TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notif_insert" ON notifications;
CREATE POLICY "notif_insert" ON notifications FOR INSERT
  TO authenticated WITH CHECK (user_id = auth.uid() OR is_super_admin());

DROP POLICY IF EXISTS "notif_update" ON notifications;
CREATE POLICY "notif_update" ON notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "notif_delete" ON notifications;
CREATE POLICY "notif_delete" ON notifications FOR DELETE
  TO authenticated USING (user_id = auth.uid());

-- ============================================
-- AUDIT_LOGS policies (insert-only for app, read for admins)
-- ============================================
DROP POLICY IF EXISTS "audit_select" ON audit_logs;
CREATE POLICY "audit_select" ON audit_logs FOR SELECT
  TO authenticated
  USING (
    is_super_admin()
    OR (school_id IS NOT NULL AND is_school_admin_or_above(school_id))
  );

DROP POLICY IF EXISTS "audit_insert" ON audit_logs;
CREATE POLICY "audit_insert" ON audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "audit_update" ON audit_logs;
CREATE POLICY "audit_update" ON audit_logs FOR UPDATE
  TO authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "audit_delete" ON audit_logs;
CREATE POLICY "audit_delete" ON audit_logs FOR DELETE
  TO authenticated USING (false);

-- ============================================
-- SUBSCRIPTION_PLANS policies (public read, super admin write)
-- ============================================
DROP POLICY IF EXISTS "sp_select" ON subscription_plans;
CREATE POLICY "sp_select" ON subscription_plans FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "sp_insert" ON subscription_plans;
CREATE POLICY "sp_insert" ON subscription_plans FOR INSERT
  TO authenticated WITH CHECK (is_super_admin());

DROP POLICY IF EXISTS "sp_update" ON subscription_plans;
CREATE POLICY "sp_update" ON subscription_plans FOR UPDATE
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

DROP POLICY IF EXISTS "sp_delete" ON subscription_plans;
CREATE POLICY "sp_delete" ON subscription_plans FOR DELETE
  TO authenticated USING (is_super_admin());

-- ============================================
-- SCHOOL_SUBSCRIPTIONS policies
-- ============================================
DROP POLICY IF EXISTS "ss_select" ON school_subscriptions;
CREATE POLICY "ss_select" ON school_subscriptions FOR SELECT
  TO authenticated
  USING (is_super_admin() OR is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "ss_insert" ON school_subscriptions;
CREATE POLICY "ss_insert" ON school_subscriptions FOR INSERT
  TO authenticated WITH CHECK (is_super_admin());

DROP POLICY IF EXISTS "ss_update" ON school_subscriptions;
CREATE POLICY "ss_update" ON school_subscriptions FOR UPDATE
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

DROP POLICY IF EXISTS "ss_delete" ON school_subscriptions;
CREATE POLICY "ss_delete" ON school_subscriptions FOR DELETE
  TO authenticated USING (is_super_admin());
