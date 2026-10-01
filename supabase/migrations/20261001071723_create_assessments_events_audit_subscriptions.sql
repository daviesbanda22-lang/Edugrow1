/*
# Assessments, Report Cards, Announcements, Events, Audit Logs & Subscriptions

1. New Tables
  - `development_areas` — pre-primary developmental domains
  - `assessment_criteria` — specific criteria within a development area
  - `student_assessments` — assessment scores per student per criterion
  - `report_cards` — published report cards per student per term
  - `announcements` — school announcements
  - `events` — school calendar events
  - `notifications` — user notifications
  - `audit_logs` — system audit trail
  - `subscription_plans` — SaaS subscription plans
  - `school_subscriptions` — school subscription records

2. Security
  - RLS enabled on all tables
  - audit_logs: insert-only for app, no updates/deletes
*/

-- Development areas (e.g., Language, Numeracy, Social Skills)
CREATE TABLE IF NOT EXISTS development_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  sort_order integer DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT da_status_check CHECK (status IN ('active', 'inactive'))
);

CREATE INDEX IF NOT EXISTS idx_da_school ON development_areas(school_id);

-- Assessment criteria within development areas
CREATE TABLE IF NOT EXISTS assessment_criteria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  development_area_id uuid NOT NULL REFERENCES development_areas(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  sort_order integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ac_school ON assessment_criteria(school_id);
CREATE INDEX IF NOT EXISTS idx_ac_da ON assessment_criteria(development_area_id);

-- Student assessments
CREATE TABLE IF NOT EXISTS student_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  criteria_id uuid NOT NULL REFERENCES assessment_criteria(id) ON DELETE CASCADE,
  score text,
  comment text,
  assessed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  assessed_date date DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sa_unique UNIQUE (student_id, term_id, criteria_id)
);

CREATE INDEX IF NOT EXISTS idx_sa_school ON student_assessments(school_id);
CREATE INDEX IF NOT EXISTS idx_sa_student ON student_assessments(student_id);
CREATE INDEX IF NOT EXISTS idx_sa_term ON student_assessments(term_id);

-- Report cards
CREATE TABLE IF NOT EXISTS report_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  teacher_comment text,
  admin_comment text,
  status text NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  published_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rc_status_check CHECK (status IN ('draft', 'published')),
  CONSTRAINT rc_unique UNIQUE (student_id, term_id)
);

CREATE INDEX IF NOT EXISTS idx_rc_school ON report_cards(school_id);
CREATE INDEX IF NOT EXISTS idx_rc_student ON report_cards(student_id);

-- Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  target_audience text NOT NULL DEFAULT 'all',
  priority text NOT NULL DEFAULT 'normal',
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ann_audience_check CHECK (target_audience IN ('all', 'teachers', 'parents', 'class')),
  CONSTRAINT ann_priority_check CHECK (priority IN ('low', 'normal', 'high', 'urgent'))
);

CREATE INDEX IF NOT EXISTS idx_ann_school ON announcements(school_id);

-- Events
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  start_date timestamptz NOT NULL,
  end_date timestamptz,
  location text,
  event_type text NOT NULL DEFAULT 'general',
  is_all_day boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ev_type_check CHECK (event_type IN ('general', 'academic', 'holiday', 'meeting', 'exam', 'social'))
);

CREATE INDEX IF NOT EXISTS idx_ev_school ON events(school_id);
CREATE INDEX IF NOT EXISTS idx_ev_start ON events(start_date);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  school_id uuid REFERENCES schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL DEFAULT 'info',
  is_read boolean NOT NULL DEFAULT false,
  link text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notif_type_check CHECK (type IN ('info', 'warning', 'success', 'error'))
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notif_school ON notifications(school_id);

-- Audit logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES schools(id) ON DELETE SET NULL,
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb DEFAULT '{}',
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_school ON audit_logs(school_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

-- Subscription plans
CREATE TABLE IF NOT EXISTS subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  price_monthly numeric NOT NULL DEFAULT 0,
  price_yearly numeric NOT NULL DEFAULT 0,
  max_students integer,
  max_teachers integer,
  features jsonb DEFAULT '[]',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- School subscriptions
CREATE TABLE IF NOT EXISTS school_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES subscription_plans(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'trial',
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  end_date date,
  trial_ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ss_status_check CHECK (status IN ('trial', 'active', 'expired', 'cancelled'))
);

CREATE INDEX IF NOT EXISTS idx_ss_school ON school_subscriptions(school_id);

-- Enable RLS on all tables
ALTER TABLE development_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_subscriptions ENABLE ROW LEVEL SECURITY;

-- Updated_at triggers
DROP TRIGGER IF EXISTS sa_updated_at ON student_assessments;
CREATE TRIGGER sa_updated_at BEFORE UPDATE ON student_assessments FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS rc_updated_at ON report_cards;
CREATE TRIGGER rc_updated_at BEFORE UPDATE ON report_cards FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS ann_updated_at ON announcements;
CREATE TRIGGER ann_updated_at BEFORE UPDATE ON announcements FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS ev_updated_at ON events;
CREATE TRIGGER ev_updated_at BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS sp_updated_at ON subscription_plans;
CREATE TRIGGER sp_updated_at BEFORE UPDATE ON subscription_plans FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS ss_updated_at ON school_subscriptions;
CREATE TRIGGER ss_updated_at BEFORE UPDATE ON school_subscriptions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
