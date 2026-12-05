-- Les missions de Tonton Toto - Database Schema
-- Run this in your Neon database console to set up the tables

-- missions table
CREATE TABLE IF NOT EXISTS missions (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  story TEXT NOT NULL,
  objective TEXT NOT NULL,
  constraints TEXT[] NOT NULL DEFAULT '{}',
  success_criteria TEXT[] NOT NULL DEFAULT '{}',
  difficulty VARCHAR(20) NOT NULL CHECK (difficulty IN ('easy', 'tricky', 'expert')),
  banner_image_url TEXT,
  setup_image_url TEXT,
  hint1 TEXT,
  hint2 TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  -- Thomas's order, 1 first. The nephew works through the missions in it.
  position INTEGER,
  -- Drafts stay hidden from the nephew until Thomas publishes them.
  is_draft BOOLEAN NOT NULL DEFAULT FALSE
);

-- submissions table
CREATE TABLE IF NOT EXISTS submissions (
  id SERIAL PRIMARY KEY,
  mission_id INTEGER NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  what_happened TEXT NOT NULL,
  what_was_hard TEXT,
  media_url TEXT,
  media_url_2 TEXT,
  submitted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  reviewed BOOLEAN DEFAULT FALSE,
  review_notes TEXT,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'needs_work')),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  -- How many of the mission's hints the nephew opened (null: not known).
  hints_used SMALLINT CHECK (hints_used BETWEEN 0 AND 2),
  -- The mission's program from the atelier, as Blockly saves it (null:
  -- programmed elsewhere, e.g. in mBlock).
  program JSONB
);

-- push_subscriptions: one row per device that turned notifications on.
-- role says whose device it is: 'kid' devices hear about reviews and new
-- missions, 'admin' devices hear about new submissions.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id SERIAL PRIMARY KEY,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  role VARCHAR(10) NOT NULL DEFAULT 'kid' CHECK (role IN ('kid', 'admin')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- native_push_tokens: the Android and iOS apps, one row per device that
-- turned notifications on. token is the device's FCM token (Android) or
-- APNs device token (iOS); apns_environment remembers whether Apple's
-- sandbox (apps installed from Xcode) or production (TestFlight, App Store)
-- accepted it. The app creates this table by itself on databases that
-- predate it.
CREATE TABLE IF NOT EXISTS native_push_tokens (
  id SERIAL PRIMARY KEY,
  token TEXT UNIQUE NOT NULL,
  platform VARCHAR(10) NOT NULL CHECK (platform IN ('ios', 'android')),
  role VARCHAR(10) NOT NULL DEFAULT 'kid' CHECK (role IN ('kid', 'admin')),
  apns_environment VARCHAR(10) CHECK (apns_environment IN ('production', 'sandbox')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Migration: Add media_url_2 column if it doesn't exist
-- ALTER TABLE submissions ADD COLUMN IF NOT EXISTS media_url_2 TEXT;

-- Migration: Add status and reviewed_at columns for feedback flow
-- ALTER TABLE submissions ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'needs_work'));
-- ALTER TABLE submissions ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE;
-- UPDATE submissions SET status = 'approved' WHERE reviewed = true AND status IS NULL;

-- Migration: devices get a role. The app adds this column by itself the
-- first time it sends a notification or registers a device.
-- ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS role VARCHAR(10) NOT NULL DEFAULT 'kid' CHECK (role IN ('kid', 'admin'));

-- Migration: missions get an order and can be drafts. The app adds these
-- columns by itself (netlify/lib/schema.ts) and numbers the existing
-- missions in the order they were created.
-- ALTER TABLE missions ADD COLUMN IF NOT EXISTS position INTEGER;
-- ALTER TABLE missions ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT FALSE;

-- Migration: submissions remember how many hints were opened (also added
-- by netlify/lib/schema.ts).
-- ALTER TABLE submissions ADD COLUMN IF NOT EXISTS hints_used SMALLINT CHECK (hints_used BETWEEN 0 AND 2);

-- Migration: submissions carry the program from the atelier (also added by
-- netlify/lib/schema.ts).
-- ALTER TABLE submissions ADD COLUMN IF NOT EXISTS program JSONB;

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_submissions_mission_id ON submissions(mission_id);
CREATE INDEX IF NOT EXISTS idx_missions_created_at ON missions(created_at DESC);

-- Sample mission for testing (optional - you can remove this)
-- INSERT INTO missions (title, story, objective, constraints, success_criteria, difficulty, hint1, hint2)
-- VALUES (
--   'Le Robot Danseur',
--   'Tonton Toto a découvert que son mBot2 adore la musique ! Mais il ne sait pas encore danser. Peux-tu lui apprendre une petite chorégraphie ?',
--   'Programme le mBot2 pour qu''il fasse une danse de 10 secondes minimum.',
--   ARRAY['Utilise au moins 3 mouvements différents', 'Le robot doit tourner au moins une fois', 'La danse doit se répéter 2 fois'],
--   ARRAY['Le robot bouge pendant au moins 10 secondes', 'On voit au moins 3 mouvements distincts', 'La danse se répète correctement'],
--   'easy',
--   'Pense à utiliser les blocs "avancer", "reculer" et "tourner" !',
--   'Tu peux mettre tous tes mouvements dans une boucle "répéter 2 fois" pour que la danse se répète.'
-- );

