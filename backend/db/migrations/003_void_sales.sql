ALTER TABLE sales
  ADD COLUMN voided_at   TIMESTAMPTZ,
  ADD COLUMN voided_by   UUID REFERENCES users(id),
  ADD COLUMN void_reason TEXT;