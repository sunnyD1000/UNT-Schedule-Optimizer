import { Router } from "express";

import { db } from "../db/database.js";

const router = Router();

router.get("/", (request, response) => {
  const { q, subject, term } = request.query;

  let sql = `
    SELECT
      c.id AS course_id,
      c.subject,
      c.number,
      c.title,
      c.credits,
      s.id AS section_id,
      s.instructor_id,
      s.section_code,
      s.instructor,
      i.rmp_rating,
      s.days,
      s.start_time,
      s.end_time,
      s.location,
      s.building_code,
      s.max_seats,
      s.open_seats,
      s.term
    FROM courses c
    INNER JOIN sections s ON s.course_id = c.id
    LEFT JOIN instructors i ON i.id = s.instructor_id
    WHERE 1 = 1
  `;

  const params: string[] = [];

  if (typeof subject === "string" && subject.trim()) {
    sql += " AND c.subject = ?";
    params.push(subject.trim().toUpperCase());
  }

  if (typeof term === "string" && term.trim()) {
    sql += " AND s.term = ?";
    params.push(term.trim());
  }

  if (typeof q === "string" && q.trim()) {
    sql += " AND (c.title LIKE ? OR c.number LIKE ? OR c.subject LIKE ?)";
    const searchTerm = `%${q.trim()}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }

  sql += " ORDER BY c.subject, c.number, s.section_code";

  const rows = db.prepare(sql).all(...params);
  response.json(rows);
});

router.get("/subjects", (_request, response) => {
  const rows = db
    .prepare("SELECT DISTINCT subject FROM courses ORDER BY subject")
    .all() as Array<{ subject: string }>;

  response.json(rows.map((row) => row.subject));
});

router.get("/:subject/:number", (request, response) => {
  const course = db
    .prepare("SELECT * FROM courses WHERE subject = ? AND number = ?")
    .get(request.params.subject.toUpperCase(), request.params.number) as
    | { credits: number; description: string | null; id: number; number: string; subject: string; title: string }
    | undefined;

  if (!course) {
    response.status(404).json({ error: "Course not found" });
    return;
  }

  const sections = db
    .prepare(`
      SELECT
        s.*,
        i.rmp_rating
      FROM sections s
      LEFT JOIN instructors i ON i.id = s.instructor_id
      WHERE s.course_id = ?
      ORDER BY s.section_code
    `)
    .all(course.id);

  response.json({ ...course, sections });
});

export default router;
