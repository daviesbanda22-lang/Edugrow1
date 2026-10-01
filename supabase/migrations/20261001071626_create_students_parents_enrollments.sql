/*
# Students, Parents & Enrollments

1. New Tables
  - `students` — student records belonging to a school
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `admission_number` (text, unique per school)
    - `first_name`, `middle_name`, `last_name` (text)
    - `date_of_birth` (date)
    - `gender` (text)
    - `address` (text)
    - `avatar_url` (text)
    - `admission_date` (date)
    - `status` (text) — 'active', 'inactive', 'graduated', 'transferred'
    - `medical_notes` (text)
    - `emergency_contact_name`, `emergency_contact_phone` (text)
    - `metadata` (jsonb) — school-specific extra fields

  - `parents` — parent/guardian records belonging to a school
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `user_id` (uuid, FK → profiles, nullable)
    - `first_name`, `last_name` (text)
    - `email`, `phone` (text)
    - `address` (text)
    - `occupation` (text)
    - `status` (text)

  - `student_parents` — many-to-many with relationship type
    - `id` (uuid, PK)
    - `student_id` (uuid, FK → students)
    - `parent_id` (uuid, FK → parents)
    - `relationship` (text) — 'mother', 'father', 'guardian'
    - `is_primary_contact` (boolean)

  - `student_enrollments` — enrolls a student into a class for a term
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `student_id` (uuid, FK → students)
    - `class_id` (uuid, FK → classes)
    - `academic_year_id` (uuid, FK → academic_years)
    - `term_id` (uuid, FK → terms)
    - `status` (text)
    - `enrolled_date` (date)

2. Security
  - RLS enabled on all tables
*/

-- Students
CREATE TABLE IF NOT EXISTS students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  admission_number text NOT NULL,
  first_name text NOT NULL,
  middle_name text,
  last_name text NOT NULL,
  date_of_birth date,
  gender text,
  address text,
  avatar_url text,
  admission_date date DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active',
  medical_notes text,
  emergency_contact_name text,
  emergency_contact_phone text,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT students_status_check CHECK (status IN ('active', 'inactive', 'graduated', 'transferred')),
  CONSTRAINT students_gender_check CHECK (gender IN ('male', 'female')),
  CONSTRAINT students_admission_unique UNIQUE (school_id, admission_number)
);

CREATE INDEX IF NOT EXISTS idx_students_school ON students(school_id);
CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);

-- Parents
CREATE TABLE IF NOT EXISTS parents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text,
  phone text,
  address text,
  occupation text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parents_status_check CHECK (status IN ('active', 'inactive'))
);

CREATE INDEX IF NOT EXISTS idx_parents_school ON parents(school_id);
CREATE INDEX IF NOT EXISTS idx_parents_user ON parents(user_id);

-- Student-Parent relationship (many-to-many)
CREATE TABLE IF NOT EXISTS student_parents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  parent_id uuid NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
  relationship text NOT NULL DEFAULT 'guardian',
  is_primary_contact boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sp_relationship_check CHECK (relationship IN ('mother', 'father', 'guardian')),
  CONSTRAINT sp_unique UNIQUE (student_id, parent_id)
);

CREATE INDEX IF NOT EXISTS idx_sp_student ON student_parents(student_id);
CREATE INDEX IF NOT EXISTS idx_sp_parent ON student_parents(parent_id);

-- Student enrollments
CREATE TABLE IF NOT EXISTS student_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active',
  enrolled_date date DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT se_status_check CHECK (status IN ('active', 'inactive', 'transferred', 'completed')),
  CONSTRAINT se_unique UNIQUE (student_id, class_id, term_id)
);

CREATE INDEX IF NOT EXISTS idx_se_school ON student_enrollments(school_id);
CREATE INDEX IF NOT EXISTS idx_se_student ON student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_se_class ON student_enrollments(class_id);
CREATE INDEX IF NOT EXISTS idx_se_ay ON student_enrollments(academic_year_id);
CREATE INDEX IF NOT EXISTS idx_se_term ON student_enrollments(term_id);

-- Enable RLS
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_enrollments ENABLE ROW LEVEL SECURITY;

-- Updated_at triggers
DROP TRIGGER IF EXISTS students_updated_at ON students;
CREATE TRIGGER students_updated_at BEFORE UPDATE ON students FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS parents_updated_at ON parents;
CREATE TRIGGER parents_updated_at BEFORE UPDATE ON parents FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS se_updated_at ON student_enrollments;
CREATE TRIGGER se_updated_at BEFORE UPDATE ON student_enrollments FOR EACH ROW EXECUTE FUNCTION update_updated_at();
