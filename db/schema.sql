-- Safarsetu Online Travel Booking Platform
-- PostgreSQL Relational Database Schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users & Authentication
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  phone VARCHAR(20) UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'agent', 'admin')),
  preferred_currency VARCHAR(3) NOT NULL DEFAULT 'INR',
  preferred_language VARCHAR(2) NOT NULL DEFAULT 'en',
  wallet_balance_inr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE saved_travellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(10),
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  date_of_birth DATE,
  gender VARCHAR(16),
  passport_number VARCHAR(32),
  passport_expiry DATE,
  nationality VARCHAR(60) DEFAULT 'Indian',
  meal_preference VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Locations (Airports, Cities & Railway Stations)
CREATE TABLE locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  iata_code VARCHAR(5) UNIQUE NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80),
  country VARCHAR(80) NOT NULL,
  country_code VARCHAR(2) NOT NULL,
  airport_name VARCHAR(160) NOT NULL,
  station_code VARCHAR(10),
  station_name VARCHAR(160),
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  is_international BOOLEAN NOT NULL DEFAULT FALSE
);

-- 3. Flights Inventory
CREATE TABLE flights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  airline VARCHAR(80) NOT NULL,
  airline_code VARCHAR(4) NOT NULL,
  flight_number VARCHAR(16) NOT NULL,
  origin_code VARCHAR(5) NOT NULL REFERENCES locations(iata_code),
  destination_code VARCHAR(5) NOT NULL REFERENCES locations(iata_code),
  departure_time TIME NOT NULL,
  arrival_time TIME NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  stops SMALLINT NOT NULL DEFAULT 0,
  stop_city VARCHAR(80),
  aircraft VARCHAR(80),
  base_price_inr NUMERIC(10, 2) NOT NULL CHECK (base_price_inr >= 0),
  seats_available INTEGER NOT NULL DEFAULT 0 CHECK (seats_available >= 0),
  is_refundable BOOLEAN NOT NULL DEFAULT FALSE,
  cabin_baggage_kg SMALLINT NOT NULL DEFAULT 7,
  checkin_baggage_kg SMALLINT NOT NULL DEFAULT 15,
  meal_included BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_flights_route ON flights (origin_code, destination_code, active);
CREATE INDEX idx_flights_price ON flights (base_price_inr);

-- 4. Hotels & Rooms Inventory
CREATE TABLE hotels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  city VARCHAR(80) NOT NULL,
  locality VARCHAR(120) NOT NULL,
  state VARCHAR(80) NOT NULL,
  property_type VARCHAR(40) NOT NULL,
  star_rating SMALLINT NOT NULL CHECK (star_rating BETWEEN 1 AND 5),
  guest_rating NUMERIC(2, 1) NOT NULL DEFAULT 4.0,
  review_count INTEGER NOT NULL DEFAULT 0,
  price_per_night_inr NUMERIC(10, 2) NOT NULL,
  original_price_inr NUMERIC(10, 2),
  amenities TEXT[] NOT NULL DEFAULT '{}',
  free_cancellation BOOLEAN NOT NULL DEFAULT TRUE,
  breakfast_included BOOLEAN NOT NULL DEFAULT FALSE,
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  description TEXT,
  policies JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_hotels_city ON hotels (city, star_rating, price_per_night_inr);

CREATE TABLE hotel_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id UUID NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  room_type VARCHAR(100) NOT NULL,
  max_adults SMALLINT NOT NULL DEFAULT 2,
  max_children SMALLINT NOT NULL DEFAULT 1,
  bed_type VARCHAR(60),
  area_sqft INTEGER,
  price_per_night_inr NUMERIC(10, 2) NOT NULL,
  total_inventory INTEGER NOT NULL DEFAULT 5,
  amenities TEXT[] NOT NULL DEFAULT '{}'
);

-- 5. Holiday Packages & Day-Wise Itineraries
CREATE TABLE holiday_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(180) NOT NULL,
  destination VARCHAR(100) NOT NULL,
  departure_city VARCHAR(80) NOT NULL,
  region VARCHAR(20) NOT NULL CHECK (region IN ('Domestic', 'International')),
  nights SMALLINT NOT NULL,
  days SMALLINT NOT NULL,
  starting_price_inr NUMERIC(10, 2) NOT NULL,
  original_price_inr NUMERIC(10, 2),
  rating NUMERIC(2, 1) NOT NULL DEFAULT 4.5,
  review_count INTEGER NOT NULL DEFAULT 0,
  best_season VARCHAR(60),
  highlights TEXT[] NOT NULL DEFAULT '{}',
  inclusions TEXT[] NOT NULL DEFAULT '{}',
  exclusions TEXT[] NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE package_itineraries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES holiday_packages(id) ON DELETE CASCADE,
  day_number SMALLINT NOT NULL,
  title VARCHAR(160) NOT NULL,
  summary TEXT NOT NULL,
  UNIQUE (package_id, day_number)
);

-- 6. Promotional Offers & Coupons
CREATE TABLE offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) UNIQUE NOT NULL,
  title VARCHAR(160) NOT NULL,
  title_hi VARCHAR(160),
  subtitle VARCHAR(200),
  category VARCHAR(20) NOT NULL CHECK (category IN ('flights', 'hotels', 'holidays', 'bank')),
  discount_type VARCHAR(10) NOT NULL CHECK (discount_type IN ('percent', 'flat')),
  discount_value NUMERIC(10, 2) NOT NULL,
  max_discount_inr NUMERIC(10, 2) NOT NULL,
  min_booking_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  valid_until DATE NOT NULL,
  terms TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 7. Bookings, Travellers, Payments & Wallet
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pnr_reference VARCHAR(16) UNIQUE NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  booking_type VARCHAR(20) NOT NULL CHECK (booking_type IN ('flight', 'hotel', 'holiday', 'train', 'cab', 'bus')),
  entity_id UUID NOT NULL,
  travel_date DATE NOT NULL,
  return_date DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'refunded')),
  base_amount_inr NUMERIC(12, 2) NOT NULL,
  taxes_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
  addons_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount_inr NUMERIC(12, 2) NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'INR',
  coupon_code VARCHAR(32) REFERENCES offers(code),
  contact_email VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(20) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bookings_user ON bookings (user_id, created_at DESC);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  gateway VARCHAR(40) NOT NULL,
  method VARCHAR(30) NOT NULL CHECK (method IN ('upi', 'card', 'netbanking', 'wallet')),
  amount_inr NUMERIC(12, 2) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('initiated', 'succeeded', 'failed', 'refunded')),
  transaction_ref VARCHAR(100) UNIQUE,
  paid_at TIMESTAMPTZ
);

CREATE TABLE wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tx_type VARCHAR(10) NOT NULL CHECK (tx_type IN ('credit', 'debit')),
  amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr > 0),
  description VARCHAR(240) NOT NULL,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Wishlists, Reviews & Newsletter
CREATE TABLE wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('destination', 'hotel', 'package')),
  item_id VARCHAR(80) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, item_type, item_id)
);

CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('hotel', 'package')),
  item_id UUID NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(160) UNIQUE NOT NULL,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Phase 3: Coupons, Booking Travellers, Add-ons, Seat Holds & Idempotency
CREATE TABLE coupons (
  code VARCHAR(32) PRIMARY KEY,
  title VARCHAR(140) NOT NULL,
  description TEXT,
  discount_type VARCHAR(10) NOT NULL CHECK (discount_type IN ('percent', 'flat')),
  discount_value NUMERIC(10, 2) NOT NULL,
  min_cart_paise BIGINT NOT NULL DEFAULT 0,
  max_discount_paise BIGINT NOT NULL,
  expires_at DATE NOT NULL,
  per_user_limit SMALLINT NOT NULL DEFAULT 1,
  applicable_types TEXT[] NOT NULL DEFAULT '{flight,hotel,package}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE booking_travellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  traveller_type VARCHAR(12) NOT NULL CHECK (traveller_type IN ('adult', 'child', 'infant')),
  title VARCHAR(10) NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  gender VARCHAR(16) NOT NULL,
  date_of_birth DATE NOT NULL,
  nationality VARCHAR(60) NOT NULL DEFAULT 'Indian',
  passport_number VARCHAR(32),
  passport_expiry DATE
);

CREATE TABLE seat_holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('flight', 'hotel', 'package')),
  item_id VARCHAR(64) NOT NULL,
  held_seats TEXT[] NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL,
  released BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_seat_holds_active ON seat_holds (item_id, released, expires_at);

CREATE TABLE idempotency_keys (
  key VARCHAR(128) PRIMARY KEY,
  scope VARCHAR(24) NOT NULL CHECK (scope IN ('booking', 'payment')),
  entity_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Phase 4: Authentication, Sessions, OTPs, Encryption, Notifications, Support & Audit Logs
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS mobile_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(20) NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS referral_code VARCHAR(16) UNIQUE,
  ADD COLUMN IF NOT EXISTS failed_login_attempts SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE saved_travellers
  ADD COLUMN IF NOT EXISTS passport_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS passport_last4 VARCHAR(4);

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT UNIQUE NOT NULL,
  device_label VARCHAR(120),
  ip_address VARCHAR(64),
  user_agent VARCHAR(240),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sessions_user_active ON sessions (user_id, revoked_at, expires_at);

CREATE TABLE otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target VARCHAR(160) NOT NULL,
  channel VARCHAR(12) NOT NULL CHECK (channel IN ('sms', 'email')),
  purpose VARCHAR(24) NOT NULL CHECK (purpose IN ('login', 'verify_mobile', 'verify_email')),
  code_hash TEXT NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0,
  max_attempts SMALLINT NOT NULL DEFAULT 5,
  resend_after TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_otps_target_purpose ON otps (target, purpose, expires_at DESC);

CREATE TABLE password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallets (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance_paise BIGINT NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
  reward_points INTEGER NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE saved_payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method_type VARCHAR(12) NOT NULL CHECK (method_type IN ('upi', 'card')),
  label VARCHAR(80) NOT NULL,
  upi_id VARCHAR(120),
  card_brand VARCHAR(24),
  card_last4 VARCHAR(4),
  card_expiry VARCHAR(5),
  token_ref VARCHAR(120),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category VARCHAR(20) NOT NULL CHECK (category IN ('booking', 'offer', 'security', 'wallet')),
  title VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);

CREATE TABLE support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference VARCHAR(24) UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  subject VARCHAR(160) NOT NULL,
  category VARCHAR(24) NOT NULL CHECK (category IN ('booking', 'refund', 'payment', 'account', 'other')),
  message TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('SUCCESS', 'FAILURE')),
  ip_address VARCHAR(64),
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_user ON audit_logs (user_id, created_at DESC);

-- 11. Phase 5: Admin Panel RBAC, CMS, Inventory, Rate Calendar, Broadcasts, Settings & Reports
CREATE TABLE roles (
  name VARCHAR(32) PRIMARY KEY,
  description VARCHAR(160) NOT NULL
);

CREATE TABLE permissions (
  key VARCHAR(64) PRIMARY KEY,
  module VARCHAR(32) NOT NULL,
  description VARCHAR(160) NOT NULL
);

CREATE TABLE role_permissions (
  role_name VARCHAR(32) NOT NULL REFERENCES roles(name) ON DELETE CASCADE,
  permission_key VARCHAR(64) NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role_name, permission_key)
);

CREATE TABLE admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role_name VARCHAR(32) NOT NULL REFERENCES roles(name),
  totp_secret_encrypted TEXT,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  ip_address VARCHAR(64),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  actor_email VARCHAR(160) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  old_value JSONB,
  new_value JSONB,
  ip_address VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_admin_audit_entity ON admin_audit_logs (entity_type, created_at DESC);

ALTER TABLE hotels ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE holiday_packages ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS moderation_status VARCHAR(16) NOT NULL DEFAULT 'APPROVED'
    CHECK (moderation_status IN ('PENDING', 'APPROVED', 'REJECTED', 'FLAGGED')),
  ADD COLUMN IF NOT EXISTS brand_reply TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;
ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS priority VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
  ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(160),
  ADD COLUMN IF NOT EXISTS internal_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ;

CREATE TABLE banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(160) NOT NULL,
  subtitle VARCHAR(240),
  cta_label VARCHAR(60),
  cta_link VARCHAR(240),
  image_url TEXT,
  placement VARCHAR(24) NOT NULL DEFAULT 'carousel',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cms_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(80) UNIQUE NOT NULL,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  seo_title VARCHAR(160),
  seo_description VARCHAR(320),
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(120) UNIQUE NOT NULL,
  title VARCHAR(180) NOT NULL,
  excerpt VARCHAR(320),
  content_html TEXT NOT NULL,
  author VARCHAR(100) NOT NULL,
  category VARCHAR(40) NOT NULL,
  cover_image TEXT,
  seo_title VARCHAR(160),
  seo_description VARCHAR(320),
  status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('published', 'draft')),
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category VARCHAR(40) NOT NULL,
  question VARCHAR(240) NOT NULL,
  answer TEXT NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel VARCHAR(16) NOT NULL CHECK (channel IN ('email', 'push', 'sms')),
  segment VARCHAR(40) NOT NULL,
  subject VARCHAR(160) NOT NULL,
  body_template TEXT NOT NULL,
  recipient_count INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'SENT',
  sent_by VARCHAR(160) NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE settings (
  key VARCHAR(64) PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_by VARCHAR(160),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type VARCHAR(16) NOT NULL CHECK (item_type IN ('flight', 'hotel', 'package')),
  item_id VARCHAR(64) NOT NULL,
  total_units INTEGER NOT NULL CHECK (total_units >= 0),
  available_units INTEGER NOT NULL CHECK (available_units >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (item_type, item_id)
);

CREATE TABLE rate_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id VARCHAR(64) NOT NULL,
  stay_date DATE NOT NULL,
  price_inr NUMERIC(10, 2) NOT NULL CHECK (price_inr >= 0),
  available_rooms SMALLINT NOT NULL DEFAULT 5 CHECK (available_rooms >= 0),
  is_blackout BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (hotel_id, stay_date)
);

CREATE TABLE refund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id VARCHAR(64) NOT NULL,
  pnr VARCHAR(24) NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 0),
  reason TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  processed_by VARCHAR(160),
  notes TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE TABLE scheduled_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type VARCHAR(32) NOT NULL,
  frequency VARCHAR(16) NOT NULL CHECK (frequency IN ('daily', 'weekly')),
  recipients TEXT NOT NULL,
  format VARCHAR(8) NOT NULL CHECK (format IN ('csv', 'pdf')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ
);

-- 12. Phase 6: Search/Filter Performance Indexes, Connection Pooling & Retention Notes
-- Recommended pool settings (pg.Pool / Drizzle / Prisma):
--   max=20, idleTimeoutMillis=30000, connectionTimeoutMillis=5000, statement_timeout=5000ms
CREATE INDEX IF NOT EXISTS idx_flights_route_price ON flights (from_code, to_code, base_price_inr);
CREATE INDEX IF NOT EXISTS idx_flights_active_stops ON flights (stops, refundable);
CREATE INDEX IF NOT EXISTS idx_hotels_city_price ON hotels (city, price_per_night_inr) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_hotels_rating_stars ON hotels (guest_rating DESC, star_rating DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_bookings_user_status ON bookings (user_id, status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_bookings_email_created ON bookings (contact_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_booking_status ON payments (booking_id, status);
CREATE INDEX IF NOT EXISTS idx_rate_calendar_lookup ON rate_calendar (hotel_id, stay_date) WHERE is_blackout = FALSE;
CREATE INDEX IF NOT EXISTS idx_refund_requests_status ON refund_requests (status, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status_sla ON support_tickets (status, sla_due_at ASC);
CREATE INDEX IF NOT EXISTS idx_reviews_moderation ON reviews (moderation_status, created_at DESC);

-- Data Retention Cleanup Job (run nightly via cron / pg_cron):
--   DELETE FROM otps WHERE expires_at < NOW() - INTERVAL '1 day';
--   DELETE FROM password_reset_tokens WHERE expires_at < NOW() - INTERVAL '1 day';
--   DELETE FROM sessions WHERE revoked_at < NOW() - INTERVAL '30 days' OR expires_at < NOW() - INTERVAL '7 days';
--   DELETE FROM seat_holds WHERE expires_at < NOW() - INTERVAL '1 day';
--   DELETE FROM idempotency_keys WHERE created_at < NOW() - INTERVAL '7 days';


