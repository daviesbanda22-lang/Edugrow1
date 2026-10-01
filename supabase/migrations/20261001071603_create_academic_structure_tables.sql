/*
# Academic Structure Tables

1. New Tables
  - `academic_years` — school academic year periods
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `name` (text) — e.g. '2026'
    - `start_date`, `end_date` (date)
    - `is_current` (boolean)
    - `status` (text) — 'active', 'completed', 'upcoming'

  - `terms` — terms within an academic year
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `academic_year_id` (uuid, FK → academic_years)
    - `name` (text) — e.g. 'Term 1'
    - `start_date`, `end_date` (date)
    - `is_current` (boolean)
    - `status` (text)

  - `classes` — school classes/grades
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `academic_year_id` (uuid, FK → academic_years)
    - `name` (text) — e.g. 'Baby Class'
    - `description` (text)
    - `capacity` (integer)
    - `status` (text)
    - `sort_order` (integer)

  - `teachers` — teacher profiles linked to user profiles
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `user_id` (uuid, FK → profiles, nullable for teachers without accounts)
    - `first_name`, `last_name` (text)
    - `email`, `phone` (text)
    - `employee_number` (text)
    - `qualification` (text)
    - `date_joined` (date)
    - `status` (text)

  - `class_teachers` — many-to-many: teachers ↔ classes
    - `id` (uuid, PK)
    - `class_id` (uuid, FK → classes)
    - `teacher_id` (uuid, FK → teachers)
    - `is_primary` (boolean)

2. Indexes
  - school_id on all tables
  - academic_year_id on terms and classes
  - unique constraints on class_teachers

3. Security
  - RLS enabled on all tables
*/

-- Academic years
CREATE TABLE IF NOT EXISTS academic_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  is_current boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'upcoming',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ay_status_check CHECK (status IN ('active', 'completed', 'upcoming')),
  CONSTRAINT ay_dates_check CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS idx_ay_school ON academic_years(school_id);

-- Terms
CREATE TABLE IF NOT EXISTS terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  is_current boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'upcoming',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT terms_status_check CHECK (status IN ('active', 'completed', 'upcoming')),
  CONSTRAINT terms_dates_check CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS idx_terms_school ON terms(school_id);
CREATE INDEX IF NOT EXISTS idx_terms_ay ON terms(academic_year_id);

-- Classes
CREATE TABLE IF NOT EXISTS classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  capacity integer DEFAULT 30,
  status text NOT NULL DEFAULT 'active',
  sort_order integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT classes_status_check CHECK (status IN ('active', 'inactive'))
);

CREATE INDEX IF NOT EXISTS idx_classes_school ON classes(school_id);
CREATE INDEX IF NOT EXISTS idx_classes_ay ON classes(academic_year_id);

-- Teachers
CREATE TABLE IF NOT EXISTS teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text,
  phone text,
  employee_number text,
  qualification text,
  date_joined date,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teachers_status_check CHECK (status IN ('active', 'inactive', 'on_leave'))
);

CREATE INDEX IF NOT EXISTS idx_teachers_school ON teachers(school_id);
CREATE INDEX IF NOT EXISTS idx_teachers_user ON teachers(user_id);

-- Class-Teacher assignments (many-to-many)
CREATE TABLE IF NOT EXISTS class_teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ct_unique UNIQUE (class_id, teacher_id)
);

CREATE INDEX IF NOT EXISTS idx_ct_class ON class_teachers(class_id);
CREATE INDEX IF NOT EXISTS idx_ct_teacher ON class_teachers(teacher_id);

-- Enable RLS
ALTER TABLE academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_teachers ENABLE ROW LEVEL SECURITY;

-- Updated_at triggers
DROP TRIGGER IF EXISTS ay_updated_at ON academic_years;
CREATE TRIGGER ay_updated_at BEFORE UPDATE ON academic_years FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS terms_updated_at ON terms;
CREATE TRIGGER terms_updated_at BEFORE UPDATE ON terms FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS classes_updated_at ON classes;
CREATE TRIGGER classes_updated_at BEFORE UPDATE ON classes FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS teachers_updated_at ON teachers;
CREATE TRIGGER teachers_updated_at BEFORE UPDATE ON teachers FOR EACH ROW EXECUTE FUNCTION update_updated_at();
