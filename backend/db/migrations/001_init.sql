CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner','staff')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  email      TEXT,
  address    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_customers_phone ON customers(phone);

CREATE TABLE products (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku           TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  category      TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('accessory','spare_part')),
  cost_price    NUMERIC(12,2) NOT NULL CHECK (cost_price >= 0),
  selling_price NUMERIC(12,2) NOT NULL CHECK (selling_price >= 0),
  stock_qty     INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 5,
  image_url     TEXT,
  active        BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE SEQUENCE ticket_no_seq START 1001;
CREATE TABLE tickets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_no       TEXT NOT NULL UNIQUE DEFAULT ('T-' || nextval('ticket_no_seq')),
  customer_id     UUID NOT NULL REFERENCES customers(id),
  device_brand    TEXT NOT NULL,
  device_model    TEXT NOT NULL,
  imei            TEXT,
  reported_fault  TEXT NOT NULL,
  accessories_left TEXT,
  status          TEXT NOT NULL DEFAULT 'received'
                  CHECK (status IN ('received','diagnosing','awaiting_parts','repaired','collected','cancelled')),
  priority        TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','urgent')),
  estimated_cost  NUMERIC(12,2) NOT NULL DEFAULT 0,
  technician_id   UUID REFERENCES users(id),
  notes           TEXT,
  date_in         TIMESTAMPTZ NOT NULL DEFAULT now(),
  expected_date   DATE,
  date_out        TIMESTAMPTZ
);
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_customer ON tickets(customer_id);

CREATE TABLE ticket_parts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id  UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL
);

CREATE TABLE payments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id  UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method     TEXT NOT NULL CHECK (method IN ('cash','transfer','pos')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE receipt_no_seq START 1001;
CREATE TABLE sales (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no     TEXT NOT NULL UNIQUE DEFAULT ('R-' || nextval('receipt_no_seq')),
  customer_id    UUID REFERENCES customers(id),
  subtotal       NUMERIC(12,2) NOT NULL,
  discount       NUMERIC(12,2) NOT NULL DEFAULT 0,
  total          NUMERIC(12,2) NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','transfer','pos')),
  cashier_id     UUID NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sale_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id    UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  name       TEXT NOT NULL,
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL
);

CREATE TABLE stock_movements (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  type       TEXT NOT NULL CHECK (type IN ('restock','sale','repair_use','adjustment')),
  quantity   INTEGER NOT NULL,  -- negative when stock leaves
  reference  TEXT,
  user_id    UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES users(id),
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  TEXT,
  details    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  id                  INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  shop_name           TEXT NOT NULL DEFAULT 'My Shop',
  address             TEXT,
  phone               TEXT,
  receipt_footer      TEXT,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5
);
INSERT INTO settings DEFAULT VALUES;