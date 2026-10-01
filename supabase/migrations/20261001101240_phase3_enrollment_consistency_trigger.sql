-- QA Fix: Prevent attendance for students not enrolled in the given class
-- Uses a BEFORE INSERT/UPDATE trigger with SECURITY DEFINER to check enrollment
-- Empty search_path, explicit schema qualification for safety

CREATE OR REPLACE FUNCTION public.check_attendance_enrollment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.student_enrollments
    WHERE student_id = NEW.student_id
      AND class_id = NEW.class_id
      AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Student % is not actively enrolled in class %', NEW.student_id, NEW.class_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_attendance_enrollment ON public.attendance_records;

CREATE TRIGGER trg_check_attendance_enrollment
  BEFORE INSERT OR UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.check_attendance_enrollment();

-- Lock down: revoke EXECUTE from anon and authenticated (only the trigger owner invokes it)
REVOKE EXECUTE ON FUNCTION public.check_attendance_enrollment() FROM anon, authenticated;
