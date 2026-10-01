/*
# Core Tables & Helper Functions

1. New Tables
  - `schools` — tenant table, each school is an independent tenant
    - `id` (uuid, PK)
    - `name` (text, not null)
    - `slug` (text, unique) — URL-friendly identifier
    - `school_type` (text) — e.g. 'pre_primary', 'primary', 'secondary'
    - `address`, `province`, `district` (text) — location info
    - `phone`, `email` (text) — contact info
    - `logo_url` (text) — school logo
    - `status` (text) — 'active', 'trial', 'suspended', 'inactive'
    - `settings` (jsonb) — flexible school settings
    - `created_at`, `updated_at` (timestamptz)

  - `profiles` — user profiles linked to auth.users
    - `id` (uuid, PK, references auth.users)
    - `email` (text)
    - `first_name`, `last_name` (text)
    - `phone` (text)
    - `avatar_url` (text)
    - `is_super_admin` (boolean) — platform-level admin flag
    - `created_at`, `updated_at` (timestamptz)

  - `school_memberships` — links users to schools with roles
    - `id` (uuid, PK)
    - `school_id` (uuid, FK → schools)
    - `user_id` (uuid, FK → profiles)
    - `role` (text) — 'school_admin', 'teacher', 'parent'
    - `status` (text) — 'active', 'inactive', 'pending'
    - `created_at`, `updated_at` (timestamptz)
    - Unique constraint on (school_id, user_id, role)

2. Functions
  - `get_user_school_ids()` — returns array of school IDs user belongs to
  - `is_school_member(p_school_id)` — checks if current user is active member of school
  - `get_user_role_in_school(p_school_id)` — returns user's role in a school
  - `is_school_admin_or_above(p_school_id)` — checks admin or super admin
  - `is_super_admin()` — checks if current user is a super admin
  - `handle_new_user()` — trigger function to create profile on auth signup

3. Triggers
  - `on_auth_user_created` — creates profile when new user signs up

4. Security
  - RLS enabled on all tables
  - Policies defined in a later migration
*/

-- Schools table
CREATE TABLE IF NOT EXISTS schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  school_type text NOT NULL DEFAULT 'pre_primary',
  address text,
  province text,
  district text,
  phone text,
  email text,
  logo_url text,
  status text NOT NULL DEFAULT 'trial',
  settings jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schools_status_check CHECK (status IN ('active', 'trial', 'suspended', 'inactive')),
  CONSTRAINT schools_type_check CHECK (school_type IN ('pre_primary', 'primary', 'secondary', 'combined'))
);

CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status);
CREATE INDEX IF NOT EXISTS idx_schools_slug ON schools(slug);

-- Profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  first_name text,
  last_name text,
  phone text,
  avatar_url text,
  is_super_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- School memberships table
CREATE TABLE IF NOT EXISTS school_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memberships_role_check CHECK (role IN ('school_admin', 'teacher', 'parent')),
  CONSTRAINT memberships_status_check CHECK (status IN ('active', 'inactive', 'pending')),
  CONSTRAINT memberships_unique UNIQUE (school_id, user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_memberships_school ON school_memberships(school_id);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON school_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_role ON school_memberships(role);

-- Enable RLS on all tables
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_memberships ENABLE ROW LEVEL SECURITY;

-- Helper: check if current user is a super admin
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
    AND is_super_admin = true
  );
END;
$$;

-- Helper: get all school IDs the user belongs to
CREATE OR REPLACE FUNCTION get_user_school_ids()
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  result uuid[];
BEGIN
  SELECT array_agg(school_id) INTO result
  FROM school_memberships
  WHERE user_id = auth.uid()
  AND status = 'active';
  RETURN COALESCE(result, '{}');
END;
$$;

-- Helper: check if current user is an active member of a school
CREATE OR REPLACE FUNCTION is_school_member(p_school_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM school_memberships
    WHERE school_id = p_school_id
    AND user_id = auth.uid()
    AND status = 'active'
  ) OR is_super_admin();
END;
$$;

-- Helper: get user's role in a school
CREATE OR REPLACE FUNCTION get_user_role_in_school(p_school_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  IF is_super_admin() THEN
    RETURN 'super_admin';
  END IF;
  SELECT role INTO v_role
  FROM school_memberships
  WHERE school_id = p_school_id
  AND user_id = auth.uid()
  AND status = 'active'
  ORDER BY
    CASE role
      WHEN 'school_admin' THEN 1
      WHEN 'teacher' THEN 2
      WHEN 'parent' THEN 3
    END
  LIMIT 1;
  RETURN v_role;
END;
$$;

-- Helper: check if user is school admin or super admin
CREATE OR REPLACE FUNCTION is_school_admin_or_above(p_school_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN is_super_admin() OR EXISTS (
    SELECT 1 FROM school_memberships
    WHERE school_id = p_school_id
    AND user_id = auth.uid()
    AND role = 'school_admin'
    AND status = 'active'
  );
END;
$$;

-- Trigger function: create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, email, first_name, last_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'last_name', '')
  );
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Apply updated_at triggers
DROP TRIGGER IF EXISTS schools_updated_at ON schools;
CREATE TRIGGER schools_updated_at
  BEFORE UPDATE ON schools
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS memberships_updated_at ON school_memberships;
CREATE TRIGGER memberships_updated_at
  BEFORE UPDATE ON school_memberships
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Revoke direct UPDATE on sensitive columns
REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (first_name, last_name, phone, avatar_url) ON profiles TO authenticated;

REVOKE UPDATE ON school_memberships FROM authenticated;
GRANT UPDATE (status) ON school_memberships TO authenticated;
