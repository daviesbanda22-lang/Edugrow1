/*
# Phase 2 Schema Additions

Adds missing columns to existing tables for Phase 2 features:

1. Modified Tables
  - `schools` — add `website` (text), `description` (text) for school profile
  - `teachers` — add `middle_name` (text), `avatar_url` (text), `notes` (text) for full teacher profile
  - `students` — update status constraint to include 'withdrawn' and 'archived'
  - `teachers` — update status constraint to include 'archived'
  - `parents` — update status constraint to include 'archived'
  - `classes` — update status constraint to include 'archived'

2. Storage
  - Create 'avatars' storage bucket for profile photos and school logos

3. Important Notes
  - No existing data is modified or deleted
  - All new columns are nullable to preserve existing rows
  - Constraints are updated safely using DROP + CREATE
*/

-- Add missing columns to schools
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'schools' AND column_name = 'website') THEN
    ALTER TABLE schools ADD COLUMN website text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'schools' AND column_name = 'description') THEN
    ALTER TABLE schools ADD COLUMN description text;
  END IF;
END $$;

-- Add missing columns to teachers
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'teachers' AND column_name = 'middle_name') THEN
    ALTER TABLE teachers ADD COLUMN middle_name text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'teachers' AND column_name = 'avatar_url') THEN
    ALTER TABLE teachers ADD COLUMN avatar_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'teachers' AND column_name = 'notes') THEN
    ALTER TABLE teachers ADD COLUMN notes text;
  END IF;
END $$;

-- Update status constraints to include 'withdrawn' and 'archived'
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_status_check;
ALTER TABLE students ADD CONSTRAINT students_status_check
  CHECK (status IN ('active', 'inactive', 'graduated', 'transferred', 'withdrawn', 'archived'));

ALTER TABLE teachers DROP CONSTRAINT IF EXISTS teachers_status_check;
ALTER TABLE teachers ADD CONSTRAINT teachers_status_check
  CHECK (status IN ('active', 'inactive', 'on_leave', 'archived'));

ALTER TABLE parents DROP CONSTRAINT IF EXISTS parents_status_check;
ALTER TABLE parents ADD CONSTRAINT parents_status_check
  CHECK (status IN ('active', 'inactive', 'archived'));

ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_status_check;
ALTER TABLE classes ADD CONSTRAINT classes_status_check
  CHECK (status IN ('active', 'inactive', 'archived'));

-- Add 'other' relationship type for student_parents
ALTER TABLE student_parents DROP CONSTRAINT IF EXISTS sp_relationship_check;
ALTER TABLE student_parents ADD CONSTRAINT sp_relationship_check
  CHECK (relationship IN ('mother', 'father', 'guardian', 'other'));

-- Create storage bucket for avatars/logos
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for avatars bucket
DROP POLICY IF EXISTS "avatars_select" ON storage.objects;
CREATE POLICY "avatars_select" ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_insert" ON storage.objects;
CREATE POLICY "avatars_insert" ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_update" ON storage.objects;
CREATE POLICY "avatars_update" ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'avatars')
  WITH CHECK (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_delete" ON storage.objects;
CREATE POLICY "avatars_delete" ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'avatars');
