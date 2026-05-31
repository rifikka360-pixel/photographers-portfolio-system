-- Run once in Supabase SQL Editor to add profile photo support
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS profile_image_url TEXT DEFAULT '';
