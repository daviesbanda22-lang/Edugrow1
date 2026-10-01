-- Secure avatar storage paths and lock down update_updated_at
-- Replaces bucket-only policies with user-scoped path policies
-- Locks down update_updated_at from anonymous RPC access

-- 1. Drop existing bucket-only policies on storage.objects
DROP POLICY IF EXISTS "avatars_select" ON storage.objects;
DROP POLICY IF EXISTS "avatars_insert" ON storage.objects;
DROP POLICY IF EXISTS "avatars_update" ON storage.objects;
DROP POLICY IF EXISTS "avatars_delete" ON storage.objects;

-- 2. Create user-scoped storage policies

-- Anyone authenticated can view avatars (needed for displaying other users photos)
CREATE POLICY "avatars_select" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'avatars');

-- Users can only upload to their own path: {their_user_id}/folder/file
CREATE POLICY "avatars_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Users can only update files in their own path
CREATE POLICY "avatars_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Users can only delete files in their own path
CREATE POLICY "avatars_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 3. Lock down update_updated_at trigger function
REVOKE EXECUTE ON FUNCTION update_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION update_updated_at() FROM anon;
REVOKE EXECUTE ON FUNCTION update_updated_at() FROM authenticated;
