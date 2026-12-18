/*
# Phase B: Resolve students <-> student_parents RLS recursion

## 1. Problem
`students_select` checked parent access by reading `student_parents`, and every
`student_parents` policy checked the student's school by reading `students`.
Each read re-applied the other table's RLS, so Postgres raised
"infinite recursion detected in policy" for every authenticated user. The error
also surfaced on tables whose SELECT policies read `student_parents`
(attendance_records, payments, payment_allocations, receipts, student_charges,
student_assessments, report_cards).

## 2. Fix
Four non-recursive helper functions perform the cross-table lookups with the
owner's privileges, so policy evaluation no longer re-enters RLS.
All are LANGUAGE sql, STABLE, SECURITY DEFINER, `SET search_path TO ''`, use
schema-qualified names only, and return a boolean about the calling user only.
- `public.is_teacher_of_student(uuid)`: caller teaches a class the student is enrolled in, same school.
- `public.is_parent_of_student(uuid)`: caller is a linked parent of the student, same school.
- `public.is_student_school_admin(uuid)`: caller is admin (or super admin) of the student's school.
- `public.can_view_student_parent_link(uuid, uuid)`: caller is a member of the student's school and is admin or the linked parent.

## 3. Policies modified (ALTER POLICY; logic equivalent to previous expressions)
- students.students_select (USING)
- student_parents.sp_select (USING)
- student_parents.sp_insert (WITH CHECK)
- student_parents.sp_update (USING, WITH CHECK)
- student_parents.sp_delete (USING)

## 4. Security
- RLS remains enabled; no policy widened; tenant isolation preserved.
- EXECUTE revoked from PUBLIC and anon; granted to authenticated.
- No table grants changed. No finance functions, tables or Phase A changes touched.
- No data modified.

## 5. Rollback
A follow-up migration restores the five previous policy expressions and then
drops the four helper functions.
*/

CREATE OR REPLACE FUNCTION public.is_teacher_of_student(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    JOIN public.student_enrollments se ON se.student_id = s.id
    JOIN public.class_teachers ct ON ct.class_id = se.class_id
    JOIN public.teachers t ON t.id = ct.teacher_id
    WHERE s.id = p_student_id
      AND t.user_id = auth.uid()
      AND t.school_id = s.school_id
  );
$fn$;

CREATE OR REPLACE FUNCTION public.is_parent_of_student(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    JOIN public.student_parents sp ON sp.student_id = s.id
    JOIN public.parents p ON p.id = sp.parent_id
    WHERE s.id = p_student_id
      AND p.user_id = auth.uid()
      AND p.school_id = s.school_id
  );
$fn$;

CREATE OR REPLACE FUNCTION public.is_student_school_admin(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    WHERE s.id = p_student_id
      AND public.is_school_admin_or_above(s.school_id)
  );
$fn$;

CREATE OR REPLACE FUNCTION public.can_view_student_parent_link(p_student_id uuid, p_parent_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    WHERE s.id = p_student_id
      AND public.is_school_member(s.school_id)
      AND (
        public.is_school_admin_or_above(s.school_id)
        OR EXISTS (
          SELECT 1 FROM public.parents p
          WHERE p.id = p_parent_id
            AND p.user_id = auth.uid()
        )
      )
  );
$fn$;

REVOKE EXECUTE ON FUNCTION public.is_teacher_of_student(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_parent_of_student(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_student_school_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_view_student_parent_link(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_teacher_of_student(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_parent_of_student(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_student_school_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_student_parent_link(uuid, uuid) TO authenticated;

ALTER POLICY students_select ON public.students
  USING (
    public.is_school_member(school_id)
    AND (
      public.is_school_admin_or_above(school_id)
      OR public.is_teacher_of_student(id)
      OR public.is_parent_of_student(id)
    )
  );

ALTER POLICY sp_select ON public.student_parents
  USING (public.can_view_student_parent_link(student_id, parent_id));

ALTER POLICY sp_insert ON public.student_parents
  WITH CHECK (public.is_student_school_admin(student_id));

ALTER POLICY sp_update ON public.student_parents
  USING (public.is_student_school_admin(student_id))
  WITH CHECK (public.is_student_school_admin(student_id));

ALTER POLICY sp_delete ON public.student_parents
  USING (public.is_student_school_admin(student_id));