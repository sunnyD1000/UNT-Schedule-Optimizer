import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

import { config } from "../config.js";

const ensureDirectory = (filePath: string): void => {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
};

ensureDirectory(config.dbPath);

export const db = new Database(config.dbPath);

db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unt_euid TEXT UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS saved_schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'My Schedule',
    sections TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject TEXT NOT NULL,
    number TEXT NOT NULL,
    title TEXT NOT NULL,
    credits INTEGER NOT NULL DEFAULT 3,
    description TEXT,
    UNIQUE(subject, number)
  );

  CREATE TABLE IF NOT EXISTS instructors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    first_name TEXT,
    last_name TEXT,
    rmp_rating REAL,
    rmp_legacy_id INTEGER,
    rmp_difficulty REAL,
    rmp_num_ratings INTEGER,
    rmp_would_take_again REAL,
    rmp_department TEXT,
    rmp_tags_json TEXT,
    rmp_source TEXT,
    rmp_updated_at TEXT,
    rmp_not_found_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    instructor_id INTEGER REFERENCES instructors(id) ON DELETE SET NULL,
    section_code TEXT NOT NULL,
    instructor TEXT,
    days TEXT,
    start_time TEXT,
    end_time TEXT,
    location TEXT,
    building_code TEXT,
    max_seats INTEGER NOT NULL DEFAULT 30,
    open_seats INTEGER NOT NULL DEFAULT 15,
    term TEXT NOT NULL DEFAULT '2025FA',
    UNIQUE(course_id, section_code, term)
  );

  CREATE TABLE IF NOT EXISTS grade_sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_key TEXT NOT NULL UNIQUE,
    term TEXT NOT NULL,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    instructor_id INTEGER REFERENCES instructors(id) ON DELETE SET NULL,
    section_number TEXT NOT NULL,
    title_snapshot TEXT NOT NULL,
    grade_a INTEGER NOT NULL DEFAULT 0,
    grade_b INTEGER NOT NULL DEFAULT 0,
    grade_c INTEGER NOT NULL DEFAULT 0,
    grade_d INTEGER NOT NULL DEFAULT 0,
    grade_f INTEGER NOT NULL DEFAULT 0,
    grade_p INTEGER NOT NULL DEFAULT 0,
    grade_np INTEGER NOT NULL DEFAULT 0,
    grade_w INTEGER NOT NULL DEFAULT 0,
    grade_wf INTEGER NOT NULL DEFAULT 0,
    grade_i INTEGER NOT NULL DEFAULT 0,
    grade_pr INTEGER NOT NULL DEFAULT 0,
    grade_npr INTEGER NOT NULL DEFAULT 0,
    grade_z INTEGER NOT NULL DEFAULT 0,
    grade_suppressed INTEGER NOT NULL DEFAULT 0,
    other_grades_json TEXT NOT NULL DEFAULT '{}',
    total_enroll INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_sections_instructor_id ON sections(instructor_id);
  CREATE INDEX IF NOT EXISTS idx_instructors_normalized_name ON instructors(normalized_name);
  CREATE INDEX IF NOT EXISTS idx_grade_sections_course_id ON grade_sections(course_id);
  CREATE INDEX IF NOT EXISTS idx_grade_sections_instructor_id ON grade_sections(instructor_id);
  CREATE INDEX IF NOT EXISTS idx_grade_sections_term ON grade_sections(term);
`);

const ensureColumn = (table: string, column: string, definition: string): void => {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
};

ensureColumn("sections", "instructor_id", "INTEGER REFERENCES instructors(id) ON DELETE SET NULL");
ensureColumn("instructors", "rmp_legacy_id", "INTEGER");
ensureColumn("instructors", "rmp_difficulty", "REAL");
ensureColumn("instructors", "rmp_num_ratings", "INTEGER");
ensureColumn("instructors", "rmp_would_take_again", "REAL");
ensureColumn("instructors", "rmp_department", "TEXT");
ensureColumn("instructors", "rmp_tags_json", "TEXT");
ensureColumn("instructors", "rmp_not_found_at", "TEXT");

db.exec(`
  UPDATE instructors
  SET
    rmp_rating = NULL,
    rmp_source = NULL,
    rmp_updated_at = NULL
  WHERE rmp_source = 'untangle-static-seed'
    AND rmp_legacy_id IS NULL
`);
