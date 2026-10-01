/*
# Attendance, Fees & Payments

1. New Tables
  - `attendance_records` — daily attendance per student
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `student_id` (uuid, FK → students)
    - `class_id` (uuid, FK → classes)
    - `term_id` (uuid, FK → terms)
    - `date` (date)
    - `status` (text) — 'present', 'absent', 'late', 'excused'
    - `notes` (text)
    - `recorded_by` (uuid, FK → profiles)

  - `fee_types` — categories of fees (tuition, transport, etc.)
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `name` (text)
    - `description` (text)
    - `status` (text)

  - `fee_structures` — fee amounts per class/term
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `fee_type_id` (uuid, FK → fee_types)
    - `academic_year_id` (uuid, FK → academic_years)
    - `term_id` (uuid, FK → terms)
    - `class_id` (uuid, FK → classes, nullable for school-wide fees)
    - `amount` (numeric)
    - `due_date` (date)

  - `student_charges` — actual fee charges applied to students
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `student_id` (uuid, FK → students)
    - `fee_structure_id` (uuid, FK → fee_structures)
    - `amount` (numeric)
    - `balance` (numeric)
    - `status` (text) — 'pending', 'partial', 'paid', 'waived'

  - `payments` — payment records
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `student_id` (uuid, FK → students)
    - `amount` (numeric)
    - `payment_method` (text)
    - `payment_date` (date)
    - `reference_number` (text)
    - `notes` (text)
    - `received_by` (uuid, FK → profiles)
    - `status` (text)

  - `receipts` — payment receipts
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `payment_id` (uuid, FK → payments)
    - `receipt_number` (text)
    - `issued_date` (date)
    - `issued_by` (uuid, FK → profiles)

2. Security
  - RLS enabled on all tables
*/

-- Attendance records
CREATE TABLE IF NOT EXISTS attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  date date NOT NULL,
  status text NOT NULL,
  notes text,
  recorded_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT att_status_check CHECK (status IN ('present', 'absent', 'late', 'excused')),
  CONSTRAINT att_unique UNIQUE (student_id, date)
);

CREATE INDEX IF NOT EXISTS idx_att_school ON attendance_records(school_id);
CREATE INDEX IF NOT EXISTS idx_att_student ON attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_att_class ON attendance_records(class_id);
CREATE INDEX IF NOT EXISTS idx_att_date ON attendance_records(date);
CREATE INDEX IF NOT EXISTS idx_att_term ON attendance_records(term_id);

-- Fee types
CREATE TABLE IF NOT EXISTS fee_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ft_status_check CHECK (status IN ('active', 'inactive'))
);

CREATE INDEX IF NOT EXISTS idx_ft_school ON fee_types(school_id);

-- Fee structures
CREATE TABLE IF NOT EXISTS fee_structures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  fee_type_id uuid NOT NULL REFERENCES fee_types(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  class_id uuid REFERENCES classes(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount >= 0),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fs_school ON fee_structures(school_id);
CREATE INDEX IF NOT EXISTS idx_fs_ft ON fee_structures(fee_type_id);
CREATE INDEX IF NOT EXISTS idx_fs_ay ON fee_structures(academic_year_id);

-- Student charges
CREATE TABLE IF NOT EXISTS student_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  fee_structure_id uuid NOT NULL REFERENCES fee_structures(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount >= 0),
  balance numeric NOT NULL CHECK (balance >= 0),
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sc_status_check CHECK (status IN ('pending', 'partial', 'paid', 'waived'))
);

CREATE INDEX IF NOT EXISTS idx_sc_school ON student_charges(school_id);
CREATE INDEX IF NOT EXISTS idx_sc_student ON student_charges(student_id);

-- Payments
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL DEFAULT 'cash',
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  reference_number text,
  notes text,
  received_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'confirmed',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pay_method_check CHECK (payment_method IN ('cash', 'bank_transfer', 'mobile_money', 'cheque', 'other')),
  CONSTRAINT pay_status_check CHECK (status IN ('pending', 'confirmed', 'cancelled'))
);

CREATE INDEX IF NOT EXISTS idx_pay_school ON payments(school_id);
CREATE INDEX IF NOT EXISTS idx_pay_student ON payments(student_id);
CREATE INDEX IF NOT EXISTS idx_pay_date ON payments(payment_date);

-- Receipts
CREATE TABLE IF NOT EXISTS receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  receipt_number text NOT NULL,
  issued_date date NOT NULL DEFAULT CURRENT_DATE,
  issued_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT receipts_number_unique UNIQUE (school_id, receipt_number)
);

CREATE INDEX IF NOT EXISTS idx_rec_school ON receipts(school_id);
CREATE INDEX IF NOT EXISTS idx_rec_payment ON receipts(payment_id);

-- Enable RLS
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;

-- Updated_at triggers
DROP TRIGGER IF EXISTS att_updated_at ON attendance_records;
CREATE TRIGGER att_updated_at BEFORE UPDATE ON attendance_records FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS ft_updated_at ON fee_types;
CREATE TRIGGER ft_updated_at BEFORE UPDATE ON fee_types FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS fs_updated_at ON fee_structures;
CREATE TRIGGER fs_updated_at BEFORE UPDATE ON fee_structures FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS sc_updated_at ON student_charges;
CREATE TRIGGER sc_updated_at BEFORE UPDATE ON student_charges FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS pay_updated_at ON payments;
CREATE TRIGGER pay_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION update_updated_at();
