-- Relations Hub: file attachments (stored privately in Cloudinary).
-- Creates one new table and one index. It does not change or drop anything else, so it is
-- safe to run on a database that already has 001_init.sql.
-- Owners: a meeting (MT-…), a follow-up (FU-…) or a manager feedback entry (FB-…).
CREATE TABLE employee_relations_attachments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type    TEXT NOT NULL CHECK (owner_type IN ('meeting', 'followup', 'feedback')),
  owner_id      TEXT NOT NULL,
  public_id     TEXT NOT NULL UNIQUE,
  resource_type TEXT NOT NULL,
  format        TEXT NOT NULL DEFAULT '',
  bytes         INTEGER NOT NULL,
  original_name TEXT NOT NULL,
  uploaded_by   UUID REFERENCES employee_relations_users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX employee_relations_attachments_owner_idx
  ON employee_relations_attachments (owner_type, owner_id);
