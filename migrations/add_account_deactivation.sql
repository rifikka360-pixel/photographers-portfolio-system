-- Run once in Supabase SQL Editor
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;

UPDATE profiles SET is_active = true WHERE is_active IS NULL;
