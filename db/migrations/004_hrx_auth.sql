-- HRX as the source of truth for ERC sign-in, roles and permissions.
-- One row per ERC user that comes from HRX: their HRX employee code and the effective
-- ERC permissions HRX granted them. Local (break-glass) accounts have no row here.
CREATE TABLE IF NOT EXISTS employee_relations_user_hrx (
  user_id       UUID PRIMARY KEY REFERENCES employee_relations_users(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL UNIQUE,
  role_name     TEXT,
  permissions   JSONB NOT NULL DEFAULT '[]'::jsonb,
  synced_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
