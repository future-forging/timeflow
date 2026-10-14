import type { DatabaseSync } from 'node:sqlite'

export interface Migration {
  version: number
  name: string
  up: (db: DatabaseSync) => void
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: (db: DatabaseSync) => {
      // 1. tasks
      db.exec(`
        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT,
          priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high')),
          planned_date TEXT NOT NULL,
          deadline_date TEXT,
          deadline_time TEXT,
          time_zone TEXT NOT NULL,
          repeat_type TEXT NOT NULL CHECK(repeat_type IN ('none', 'daily', 'weekdays', 'weekly', 'monthly')),
          repeat_interval INTEGER NOT NULL DEFAULT 1,
          repeat_weekdays TEXT,
          repeat_end_type TEXT NOT NULL CHECK(repeat_end_type IN ('never', 'until', 'count')),
          repeat_end_date TEXT,
          repeat_count INTEGER,
          effective_until_date TEXT,
          reminder_enabled INTEGER NOT NULL DEFAULT 0,
          remind_before_minutes INTEGER,
          created_at_utc TEXT NOT NULL,
          updated_at_utc TEXT NOT NULL,
          deleted_at_utc TEXT
        );
      `)

      // 2. tags
      db.exec(`
        CREATE TABLE IF NOT EXISTS tags (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          color TEXT NOT NULL,
          created_at_utc TEXT NOT NULL
        );
      `)

      // 3. task_tags
      db.exec(`
        CREATE TABLE IF NOT EXISTS task_tags (
          task_id TEXT NOT NULL,
          tag_id TEXT NOT NULL,
          PRIMARY KEY (task_id, tag_id),
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
          FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
        );
      `)

      // 4. task_occurrences
      db.exec(`
        CREATE TABLE IF NOT EXISTS task_occurrences (
          task_id TEXT NOT NULL,
          occurrence_date TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('pending', 'completed', 'skipped')),
          completed_at_utc TEXT,
          completed_local_date TEXT,
          reminded_at_utc TEXT,
          updated_at_utc TEXT NOT NULL,
          PRIMARY KEY (task_id, occurrence_date),
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
        );
      `)

      // Indexes
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_tasks_planned_date ON tasks(planned_date);
        CREATE INDEX IF NOT EXISTS idx_task_occurrences_completed_local_date ON task_occurrences(completed_local_date);
        CREATE INDEX IF NOT EXISTS idx_task_occurrences_status ON task_occurrences(status);
        CREATE INDEX IF NOT EXISTS idx_task_tags_tag_id ON task_tags(tag_id);
      `)
    }
  },
  {
    version: 2,
    name: 'add_reminder_sound',
    up: (db: DatabaseSync) => {
      try {
        db.exec(`ALTER TABLE tasks ADD COLUMN reminder_sound TEXT;`)
      } catch {
        // Column may already exist
      }
    }
  },
  {
    version: 3,
    name: 'add_occurrence_overrides',
    up: (db: DatabaseSync) => {
      try {
        db.exec(`ALTER TABLE task_occurrences ADD COLUMN description_override TEXT;`)
      } catch {
        // Column may already exist
      }
      try {
        db.exec(`ALTER TABLE task_occurrences ADD COLUMN title_override TEXT;`)
      } catch {
        // Column may already exist
      }
    }
  }
]

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `)

  const stmt = db.prepare('SELECT version FROM schema_migrations')
  const appliedRows = stmt.all() as Array<{ version: number }>
  const appliedVersions = new Set(appliedRows.map((r) => r.version))

  const insertMigration = db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')

  for (const migration of migrations) {
    if (!appliedVersions.has(migration.version)) {
      console.log(`Applying migration ${migration.version}: ${migration.name}`)
      migration.up(db)
      insertMigration.run(migration.version, migration.name, new Date().toISOString())
    }
  }
}
