import { Router } from "express";

import { db } from "../db/database.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

type SavedScheduleRow = {
  created_at: string;
  id: number;
  name: string;
  sections: string;
  updated_at: string;
  user_id: number;
};

const parseSections = (raw: string): number[] => JSON.parse(raw) as number[];

router.get("/", (request, response) => {
  const rows = db
    .prepare(
      "SELECT * FROM saved_schedules WHERE user_id = ? ORDER BY updated_at DESC"
    )
    .all(request.user!.id) as SavedScheduleRow[];

  response.json(
    rows.map((row) => ({
      ...row,
      sections: parseSections(row.sections)
    }))
  );
});

router.post("/", (request, response) => {
  const { name = "My Schedule", sections } = request.body as {
    name?: string;
    sections?: unknown;
  };

  if (!Array.isArray(sections)) {
    response.status(400).json({ error: "`sections` must be an array of section IDs" });
    return;
  }

  const result = db
    .prepare(`
      INSERT INTO saved_schedules (user_id, name, sections)
      VALUES (?, ?, ?)
    `)
    .run(request.user!.id, name, JSON.stringify(sections));

  const schedule = db
    .prepare("SELECT * FROM saved_schedules WHERE id = ?")
    .get(result.lastInsertRowid) as SavedScheduleRow | undefined;

  response.status(201).json({
    ...schedule,
    sections: schedule ? parseSections(schedule.sections) : sections
  });
});

router.put("/:id", (request, response) => {
  const { name, sections } = request.body as {
    name?: string;
    sections?: unknown;
  };

  const existing = db
    .prepare("SELECT * FROM saved_schedules WHERE id = ? AND user_id = ?")
    .get(request.params.id, request.user!.id) as SavedScheduleRow | undefined;

  if (!existing) {
    response.status(404).json({ error: "Schedule not found" });
    return;
  }

  db.prepare(`
    UPDATE saved_schedules
    SET name = ?, sections = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name ?? existing.name,
    Array.isArray(sections) ? JSON.stringify(sections) : existing.sections,
    existing.id
  );

  const updated = db
    .prepare("SELECT * FROM saved_schedules WHERE id = ?")
    .get(existing.id) as SavedScheduleRow;

  response.json({
    ...updated,
    sections: parseSections(updated.sections)
  });
});

router.delete("/:id", (request, response) => {
  const result = db
    .prepare("DELETE FROM saved_schedules WHERE id = ? AND user_id = ?")
    .run(request.params.id, request.user!.id);

  if (result.changes === 0) {
    response.status(404).json({ error: "Schedule not found" });
    return;
  }

  response.json({ ok: true });
});

export default router;
