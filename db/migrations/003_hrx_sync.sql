-- Relations Hub: HRX employee sync state (last sync time and the incremental cursor).
-- Creates one new table. It does not change or drop anything else.
CREATE TABLE employee_relations_sync_state (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
