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

  CREATE TABLE IF NOT EXISTS sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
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
`);
