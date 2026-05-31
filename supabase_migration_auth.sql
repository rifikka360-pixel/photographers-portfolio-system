-- Run this in Supabase SQL Editor if you already created the database
-- Adds email + password_hash columns needed for login when Supabase Email provider is disabled

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;
