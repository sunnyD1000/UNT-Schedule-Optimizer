import fs from "node:fs";
import path from "node:path";

import { db } from "./database.js";

type CourseRow = {
  credits: number;
  number: string;
  subject: string;
  title: string;
};

type SectionRow = {
  buildingCode: string;
  courseId: number;
  days: string;
  endTime: string;
  instructor: string;
  location: string;
  maxSeats: number;
  openSeats: number;
  sectionCode: string;
  startTime: string;
  term: string;
};

const csvPath = path.resolve(process.cwd(), "data/compD.csv");

const insertCourse = db.prepare(`
  INSERT INTO courses (subject, number, title, credits)
  VALUES (@subject, @number, @title, @credits)
  ON CONFLICT(subject, number) DO NOTHING
`);

const selectCourseId = db.prepare(
  "SELECT id FROM courses WHERE subject = ? AND number = ?"
);

const insertSection = db.prepare(`
  INSERT INTO sections (
    course_id,
    section_code,
    instructor,
    days,
    start_time,
    end_time,
    location,
    building_code,
    max_seats,
    open_seats,
    term
  ) VALUES (
    @courseId,
    @sectionCode,
    @instructor,
    @days,
    @startTime,
    @endTime,
    @location,
    @buildingCode,
    @maxSeats,
    @openSeats,
    @term
  )
  ON CONFLICT(course_id, section_code, term) DO UPDATE SET
    instructor = excluded.instructor,
    days = excluded.days,
    start_time = excluded.start_time,
    end_time = excluded.end_time,
    location = excluded.location,
    building_code = excluded.building_code,
    max_seats = excluded.max_seats,
    open_seats = excluded.open_seats
`);

const parseBuildingCode = (location: string): string => {
  const match = location.match(/\(([^)]+)\)/);
  return match?.[1] ?? "UNT";
};

const splitCourseNumber = (raw: string): Pick<CourseRow, "number" | "subject"> => {
  const normalized = raw.trim().toUpperCase();
  return {
    subject: normalized.replace(/\d.*/, ""),
    number: normalized.replace(/^[A-Z]+/, "")
  };
};

const toCourseRow = (rawCourseNumber: string): CourseRow => {
  const { number, subject } = splitCourseNumber(rawCourseNumber);
  return {
    credits: 3,
    number,
    subject,
    title: `${subject} ${number}`
  };
};

const toSectionRow = (
  courseId: number,
  fields: string[],
  location: string
): SectionRow => ({
  buildingCode: parseBuildingCode(location),
  courseId,
  days: fields[5].trim(),
  endTime: fields[4].trim(),
  instructor: fields[2].trim(),
  location,
  maxSeats: 30,
  openSeats: 15,
  sectionCode: fields[1].trim(),
  startTime: fields[3].trim(),
  term: "2025FA"
});

const seed = (): void => {
  const csv = fs.readFileSync(csvPath, "utf8");
  const rows = csv.trim().split("\n").slice(1);

  const seedTransaction = db.transaction(() => {
    db.exec("DELETE FROM sections; DELETE FROM courses;");

    for (const row of rows) {
      const fields = row.split(",");
      const location = fields.slice(6).join(",").trim();
      const course = toCourseRow(fields[0]);

      insertCourse.run(course);

      const selectedCourse = selectCourseId.get(course.subject, course.number) as
        | { id: number }
        | undefined;

      if (!selectedCourse) {
        throw new Error(`Missing course after insert: ${course.subject} ${course.number}`);
      }

      insertSection.run(toSectionRow(selectedCourse.id, fields, location));
    }
  });

  seedTransaction();
  console.log(`Seeded ${rows.length} sections from ${path.basename(csvPath)}.`);
};

seed();
