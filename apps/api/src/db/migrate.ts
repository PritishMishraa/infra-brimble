import { rawDb } from "./client.ts";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS deployments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  source_kind TEXT NOT NULL,
  source_repo TEXT,
  source_ref TEXT,
  upload_id TEXT,
  image_tag TEXT,
  container_id TEXT,
  port INTEGER,
  env_json TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS deployment_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deployment_id TEXT NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  ts TEXT NOT NULL,
  stream TEXT NOT NULL,
  line TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_logs_dep_seq
  ON deployment_logs(deployment_id, seq);

CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deployment_id TEXT NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
  tag TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`;

export const runMigrations = (): void => {
  rawDb.run(SCHEMA_SQL);
};

if (import.meta.main) {
  runMigrations();
  console.log("migrations applied");
}
