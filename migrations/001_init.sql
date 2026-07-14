-- African Hill Resort — initial schema
-- Run this once against your Railway Postgres database.

CREATE TABLE IF NOT EXISTS admin_users (
  id            SERIAL PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rooms (
  id          SERIAL PRIMARY KEY,
  slug        TEXT,
  name        TEXT NOT NULL,
  description TEXT,
  base_price  NUMERIC(10,2) NOT NULL DEFAULT 0,
  capacity    INTEGER NOT NULL DEFAULT 1,
  total_units INTEGER NOT NULL DEFAULT 1,
  images      JSONB,     -- [{type:'image'|'video', src:'images/...'}, ...]
  chips       JSONB,     -- [{icon:'fas fa-...', label:'...'}, ...]
  amenities   JSONB,     -- [{icon:'fas fa-...', label:'...'}, ...]
  active      BOOLEAN NOT NULL DEFAULT true,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id               SERIAL PRIMARY KEY,
  booking_ref      TEXT NOT NULL,
  room_id          INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
  room_type        TEXT,
  guest_name       TEXT NOT NULL,
  email            TEXT NOT NULL,
  phone            TEXT NOT NULL,
  nationality      TEXT,
  guests           INTEGER,
  check_in         DATE,
  check_out        DATE,
  nights           INTEGER,
  total_price      NUMERIC(10,2) NOT NULL DEFAULT 0,
  services         JSONB,             -- [{name, price}, ...] every service in the booking, not just the room
  payment_method   TEXT DEFAULT 'Hubtel Online',
  payment_ref      TEXT,              -- Hubtel transaction reference
  special_requests TEXT,
  status           TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | pending | cancelled
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit trail of every Hubtel payment event (initiate + webhook callbacks).
-- Not required by the frontend directly, but gives you a source of truth
-- independent of the browser redirect, which is what the old Netlify/Supabase
-- setup was missing.
CREATE TABLE IF NOT EXISTS payments (
  id           SERIAL PRIMARY KEY,
  ref_no       TEXT NOT NULL,
  hubtel_ref   TEXT,
  amount       NUMERIC(10,2),
  status       TEXT NOT NULL DEFAULT 'initiated', -- initiated | success | failed | cancelled
  raw_payload  JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_room_dates ON bookings(room_id, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_payments_ref_no ON payments(ref_no);
