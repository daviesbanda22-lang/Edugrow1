-- Phase 3: Seed realistic attendance test data for Little Stars
-- Uses existing classes, students, and current term (Term 2)
-- Creates attendance for the last 5 school days with varied statuses

INSERT INTO attendance_records (school_id, student_id, class_id, term_id, date, status, notes)
SELECT
  se.school_id,
  se.student_id,
  se.class_id,
  se.term_id,
  d.att_date,
  CASE
    WHEN random() < 0.75 THEN 'present'
    WHEN random() < 0.85 THEN 'late'
    WHEN random() < 0.92 THEN 'absent'
    ELSE 'excused'
  END,
  CASE WHEN random() < 0.1 THEN 'Had a note from parent' ELSE NULL END
FROM student_enrollments se
CROSS JOIN (
  SELECT (CURRENT_DATE - (n || ' days')::interval)::date AS att_date
  FROM generate_series(1, 5) AS n
  WHERE extract(dow FROM (CURRENT_DATE - (n || ' days')::interval)::date) NOT IN (0, 6)
) d
WHERE se.status = 'active'
ON CONFLICT (student_id, date) DO NOTHING;
