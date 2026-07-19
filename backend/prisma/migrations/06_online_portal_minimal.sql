-- ============================================================================
-- BITEBUDDY ONLINE PORTAL SCHEMA MIGRATION & SCHEMAS CONSOLIDATION
-- Version: 1.1.0  |  Date: 2026-06-03
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── 1. CONSOLIDATE TABLES & RESTAURANT_TABLES ───────────────────────────────

-- Drop views dependent on restaurant_tables
DROP VIEW IF EXISTS active_sessions_summary;

-- Drop foreign keys pointing to the old empty tables table
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_table_id_fkey;
ALTER TABLE priority_events DROP CONSTRAINT IF EXISTS tables_priority_events_fkey;
ALTER TABLE priority_events DROP CONSTRAINT IF EXISTS priority_events_table_id_fkey;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_table_id_fkey;

-- Drop the old tables table (which has 0 rows)
DROP TABLE IF EXISTS tables CASCADE;

-- Rename restaurant_tables to tables
ALTER TABLE restaurant_tables RENAME TO tables;

-- Add required columns to the new tables table for multi-tenant and layout compatibility
ALTER TABLE tables ADD COLUMN IF NOT EXISTS restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE;
ALTER TABLE tables ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES branches(id);
ALTER TABLE tables ADD COLUMN IF NOT EXISTS section VARCHAR(100);
ALTER TABLE tables ADD COLUMN IF NOT EXISTS coord_x DECIMAL(10,2);
ALTER TABLE tables ADD COLUMN IF NOT EXISTS coord_y DECIMAL(10,2);
ALTER TABLE tables ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'available';

-- Set default values for restaurant_id (pointing to default restaurant dynamically)
UPDATE tables SET restaurant_id = (SELECT id FROM restaurants LIMIT 1) WHERE restaurant_id IS NULL;
ALTER TABLE tables ALTER COLUMN restaurant_id SET NOT NULL;

-- Synchronize location and section values
UPDATE tables SET section = location WHERE section IS NULL;

-- Recreate foreign key constraints referencing the new tables table
ALTER TABLE reservations ADD CONSTRAINT reservations_table_id_fkey FOREIGN KEY (table_id) REFERENCES tables(id);
ALTER TABLE priority_events ADD CONSTRAINT priority_events_table_id_fkey FOREIGN KEY (table_id) REFERENCES tables(id);
ALTER TABLE orders ADD CONSTRAINT orders_table_id_fkey FOREIGN KEY (table_id) REFERENCES tables(id);

-- Recreate active_sessions_summary view pointing to the unified tables table
CREATE OR REPLACE VIEW active_sessions_summary AS
SELECT 
    ts.id,
    ts.session_code,
    ts.table_number,
    t.table_name,
    ts.guest_name,
    ts.phone_number,
    ts.party_size,
    (SELECT COUNT(*)::int FROM session_members sm WHERE sm.session_id = ts.id) as members_joined,
    (SELECT COUNT(*)::int FROM orders o WHERE o.session_id = ts.id) as total_orders,
    COALESCE((SELECT SUM(o.total_amount) FROM orders o WHERE o.session_id = ts.id), 0.00) as session_total,
    ts.created_at,
    ts.expires_at,
    EXTRACT(EPOCH FROM (ts.expires_at - CURRENT_TIMESTAMP))/60 as minutes_remaining
FROM table_sessions ts
LEFT JOIN tables t ON ts.table_number = t.table_number
WHERE ts.status = 'active' AND ts.expires_at > CURRENT_TIMESTAMP;

-- Recreate restaurant_tables view for backward compatibility (so old queries don't break)
CREATE OR REPLACE VIEW restaurant_tables AS 
SELECT 
    id, 
    table_number, 
    table_name, 
    capacity, 
    location, 
    qr_code_data, 
    is_active, 
    created_at, 
    updated_at
FROM tables;

-- ── 2. CREATE NEW PORTAL TABLES ─────────────────────────────────────────────

-- NEW TABLE: customer_addresses
CREATE TABLE IF NOT EXISTS customer_addresses (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id   UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    address_type  VARCHAR(50) NOT NULL CHECK (address_type IN ('home','work','other')),
    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),
    city          VARCHAR(100) NOT NULL,
    state         VARCHAR(100),
    postal_code   VARCHAR(20) NOT NULL,
    latitude      DECIMAL(10,8),
    longitude     DECIMAL(11,8),
    is_default    BOOLEAN DEFAULT false,
    is_active     BOOLEAN DEFAULT true,
    created_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- NEW TABLE: review_reminders
CREATE TABLE IF NOT EXISTS review_reminders (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id                UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    customer_id             UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    reminder_delay_minutes  INTEGER NOT NULL,
    scheduled_for           TIMESTAMP WITH TIME ZONE NOT NULL,
    status                  VARCHAR(50) DEFAULT 'scheduled' CHECK (status IN ('scheduled','sent','completed','cancelled')),
    sent_at                 TIMESTAMP WITH TIME ZONE,
    email_sent              BOOLEAN DEFAULT false,
    sms_sent                BOOLEAN DEFAULT false,
    app_notification_sent   BOOLEAN DEFAULT false,
    created_at              TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- NEW TABLE: customer_complaints
CREATE SEQUENCE IF NOT EXISTS complaint_number_seq START 1;

CREATE TABLE IF NOT EXISTS customer_complaints (
    id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id          UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    order_id             UUID REFERENCES orders(id) ON DELETE SET NULL,
    reservation_id       UUID REFERENCES reservations(id) ON DELETE SET NULL,
    complaint_number     VARCHAR(50) UNIQUE,
    complaint_type       VARCHAR(100) NOT NULL,
    priority             VARCHAR(50) DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
    subject              VARCHAR(255) NOT NULL,
    description          TEXT NOT NULL,
    photo_urls           TEXT[],
    video_urls           TEXT[],
    status               VARCHAR(50) DEFAULT 'open' CHECK (status IN ('open','acknowledged','investigating','resolved','closed','escalated')),
    assigned_to          UUID REFERENCES staff(id) ON DELETE SET NULL,
    resolution_notes     TEXT,
    compensation_offered VARCHAR(255),
    compensation_amount  DECIMAL(10,2),
    resolution_rating    DECIMAL(2,1) CHECK (resolution_rating BETWEEN 1.0 AND 5.0),
    resolution_feedback  TEXT,
    submitted_at         TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    acknowledged_at      TIMESTAMP WITH TIME ZONE,
    resolved_at          TIMESTAMP WITH TIME ZONE,
    closed_at            TIMESTAMP WITH TIME ZONE,
    created_at           TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- NEW TABLE: complaint_status_history
CREATE TABLE IF NOT EXISTS complaint_status_history (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    complaint_id UUID NOT NULL REFERENCES customer_complaints(id) ON DELETE CASCADE,
    old_status   VARCHAR(50),
    new_status   VARCHAR(50) NOT NULL,
    changed_by   UUID REFERENCES staff(id) ON DELETE SET NULL,
    notes        TEXT,
    created_at   TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ── 3. EXTEND EXISTING TABLES ───────────────────────────────────────────────

-- EXTEND: orders
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivery_address          TEXT,
  ADD COLUMN IF NOT EXISTS delivery_instructions     TEXT,
  ADD COLUMN IF NOT EXISTS estimated_delivery_time   TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS actual_delivery_time      TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS delivery_charge           DECIMAL(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tracking_url              VARCHAR(500),
  ADD COLUMN IF NOT EXISTS is_instant_addon_allowed  BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS review_requested_at       TIMESTAMP WITH TIME ZONE;

-- EXTEND: order_items
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS is_instant_addon  BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS added_at          TIMESTAMP WITH TIME ZONE;

-- EXTEND: reservations
ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS table_preference   VARCHAR(100),
  ADD COLUMN IF NOT EXISTS special_occasion   VARCHAR(100),
  ADD COLUMN IF NOT EXISTS online_preferences JSONB;

-- EXTEND: reviews
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS delivery_rating  INTEGER CHECK (delivery_rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS photo_urls       TEXT[],
  ADD COLUMN IF NOT EXISTS is_anonymous     BOOLEAN DEFAULT false;

-- ── 4. INDEXES ──────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer
  ON customer_addresses(customer_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_customer_addresses_default
  ON customer_addresses(customer_id, is_default) WHERE is_default = true;
CREATE INDEX IF NOT EXISTS idx_orders_delivery_time
  ON orders(estimated_delivery_time) WHERE estimated_delivery_time IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_review_reminders_scheduled
  ON review_reminders(scheduled_for, status) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_review_reminders_order    ON review_reminders(order_id);
CREATE INDEX IF NOT EXISTS idx_review_reminders_customer ON review_reminders(customer_id);
CREATE INDEX IF NOT EXISTS idx_review_reminders_status   ON review_reminders(status);
CREATE INDEX IF NOT EXISTS idx_customer_complaints_customer
  ON customer_complaints(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_complaints_order
  ON customer_complaints(order_id);
CREATE INDEX IF NOT EXISTS idx_customer_complaints_type
  ON customer_complaints(complaint_type);
CREATE INDEX IF NOT EXISTS idx_customer_complaints_priority
  ON customer_complaints(priority);
CREATE INDEX IF NOT EXISTS idx_customer_complaints_status
  ON customer_complaints(status, priority);
CREATE INDEX IF NOT EXISTS idx_customer_complaints_assigned
  ON customer_complaints(assigned_to) WHERE assigned_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customer_complaints_open
  ON customer_complaints(status)
  WHERE status IN ('open','acknowledged','investigating');
CREATE INDEX IF NOT EXISTS idx_complaint_status_history_complaint
  ON complaint_status_history(complaint_id);

-- ── 5. FUNCTIONS & TRIGGERS ─────────────────────────────────────────────────

-- Function: Schedule review reminder on order completion
CREATE OR REPLACE FUNCTION schedule_review_reminder()
RETURNS TRIGGER AS $$
DECLARE delay_minutes INTEGER;
BEGIN
  IF NEW.status IN ('delivered','completed','served')
  AND OLD.status NOT IN ('delivered','completed','served') THEN
    delay_minutes := CASE
      WHEN NEW.total_amount < 500  THEN 40
      WHEN NEW.total_amount < 1500 THEN 60
      WHEN NEW.total_amount < 3000 THEN 90
      ELSE 120
    END;
    INSERT INTO review_reminders (order_id, customer_id, reminder_delay_minutes, scheduled_for)
    VALUES (NEW.id, NEW.customer_id, delay_minutes,
            CURRENT_TIMESTAMP + (delay_minutes || ' minutes')::INTERVAL);
    UPDATE orders SET review_requested_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS schedule_review_reminder_trigger ON orders;
CREATE TRIGGER schedule_review_reminder_trigger
  AFTER UPDATE ON orders FOR EACH ROW
  EXECUTE FUNCTION schedule_review_reminder();

-- Function: Auto-generate complaint number
CREATE OR REPLACE FUNCTION generate_complaint_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.complaint_number IS NULL THEN
    NEW.complaint_number := 'CMP' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD')
                            || LPAD(NEXTVAL('complaint_number_seq')::TEXT, 6, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS generate_complaint_number_trigger ON customer_complaints;
CREATE TRIGGER generate_complaint_number_trigger
  BEFORE INSERT ON customer_complaints FOR EACH ROW
  EXECUTE FUNCTION generate_complaint_number();

-- Function: Track complaint status changes
CREATE OR REPLACE FUNCTION track_complaint_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO complaint_status_history (complaint_id, old_status, new_status)
    VALUES (NEW.id, OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS track_complaint_status_change_trigger ON customer_complaints;
CREATE TRIGGER track_complaint_status_change_trigger
  AFTER UPDATE ON customer_complaints FOR EACH ROW
  EXECUTE FUNCTION track_complaint_status_change();

-- Generic updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_customer_addresses_updated_at ON customer_addresses;
CREATE TRIGGER update_customer_addresses_updated_at
  BEFORE UPDATE ON customer_addresses FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_review_reminders_updated_at ON review_reminders;
CREATE TRIGGER update_review_reminders_updated_at
  BEFORE UPDATE ON review_reminders FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_customer_complaints_updated_at ON customer_complaints;
CREATE TRIGGER update_customer_complaints_updated_at
  BEFORE UPDATE ON customer_complaints FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

COMMIT;
