-- Phase 3: Add composite indexes for common attendance queries
-- These supplement the existing single-column indexes for multi-column lookups

-- School + date: admin daily view
CREATE INDEX IF NOT EXISTS idx_att_school_date ON attendance_records (school_id, date);

-- School + class + date: class daily attendance marking
CREATE INDEX IF NOT EXISTS idx_att_school_class_date ON attendance_records (school_id, class_id, date);

-- Student + term: student term summary
CREATE INDEX IF NOT EXISTS idx_att_student_term ON attendance_records (student_id, term_id);

-- Term + class + date: term-scoped class queries
CREATE INDEX IF NOT EXISTS idx_att_term_class_date ON attendance_records (term_id, class_id, date);
