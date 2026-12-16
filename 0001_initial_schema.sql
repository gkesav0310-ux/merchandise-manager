PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sales_representatives (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'sales_representative')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (name IN ('Winter Event', 'Summer Event')),
  event_year INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(name, event_year)
);

CREATE TABLE IF NOT EXISTS pitching_locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

CREATE TABLE IF NOT EXISTS pitching_time_slots (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  label TEXT NOT NULL,
  starts_at TEXT,
  ends_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  UNIQUE(event_id, label)
);

CREATE TABLE IF NOT EXISTS event_prices (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  size TEXT NOT NULL CHECK (size IN ('XS','S','M','L','XL','XXL','XXXL')),
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  effective_from TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  set_by TEXT NOT NULL REFERENCES sales_representatives(id)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  student_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  registration_number TEXT NOT NULL,
  department TEXT NOT NULL,
  study_year TEXT NOT NULL,
  size TEXT NOT NULL CHECK (size IN ('XS','S','M','L','XL','XXL','XXXL')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
  total_amount_minor INTEGER NOT NULL CHECK (total_amount_minor >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash','UPI')),
  sales_representative_id TEXT NOT NULL REFERENCES sales_representatives(id),
  pitching_location_id TEXT NOT NULL REFERENCES pitching_locations(id),
  pitching_time_slot_id TEXT NOT NULL REFERENCES pitching_time_slots(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_event_created ON orders(event_id, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_sales_representative ON orders(sales_representative_id, event_id);
CREATE INDEX IF NOT EXISTS idx_orders_location ON orders(pitching_location_id);
CREATE INDEX IF NOT EXISTS idx_orders_time_slot ON orders(pitching_time_slot_id);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL REFERENCES sales_representatives(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  sales_representative_id TEXT NOT NULL REFERENCES sales_representatives(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

INSERT OR IGNORE INTO pitching_locations (id, name) VALUES
  ('loc-vinaya-1', 'Vinaya 1'),
  ('loc-vinaya-2', 'Vinaya 2'),
  ('loc-pv', 'PV'),
  ('loc-kc', 'KC'),
  ('loc-krc', 'KRC'),
  ('loc-sps', 'SPS'),
  ('loc-arundathi', 'Arundathi'),
  ('loc-ahalya', 'Ahalya'),
  ('loc-sv', 'SV'),
  ('loc-other', 'Other');
