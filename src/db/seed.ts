import fs from "node:fs";
import path from "node:path";

import { db } from "./database.js";
import { parseInstructorName } from "../lib/names.js";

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
  instructorId: number;
  location: string;
  maxSeats: number;
  openSeats: number;
  sectionCode: string;
  startTime: string;
  term: string;
};

type JeffGradeRow = {
  desc?: string;
  grades?: Record<string, string | number>;
  num: string;
  prof?: string;
  sect: string;
  subj: string;
  term: string;
};

const csvPath = path.resolve(process.cwd(), "data/compD.csv");
const gradeDistributionPath = path.resolve(
  process.cwd(),
  "data/grade-distributions/complete.json"
);
const knownGradeKeys = new Set([
  "A",
  "B",
  "C",
  "D",
  "F",
  "P",
  "NP",
  "W",
  "WF",
  "I",
  "PR",
  "NPR",
  "Z",
  "***"
]);

const insertCourse = db.prepare(`
  INSERT INTO courses (subject, number, title, credits)
  VALUES (@subject, @number, @title, @credits)
  ON CONFLICT(subject, number) DO UPDATE SET
    title = CASE
      WHEN courses.title = courses.subject || ' ' || courses.number THEN excluded.title
      ELSE courses.title
    END,
    credits = excluded.credits
`);

const selectCourseId = db.prepare(
  "SELECT id FROM courses WHERE subject = ? AND number = ?"
);

const upsertInstructor = db.prepare(`
  INSERT INTO instructors (
    name,
    normalized_name,
    first_name,
    last_name
  ) VALUES (
    @name,
    @normalizedName,
    @firstName,
    @lastName
  )
  ON CONFLICT(normalized_name) DO UPDATE SET
    name = excluded.name,
    first_name = excluded.first_name,
    last_name = excluded.last_name
`);

const selectInstructorId = db.prepare(
  "SELECT id FROM instructors WHERE normalized_name = ?"
);

const insertSection = db.prepare(`
  INSERT INTO sections (
    course_id,
    instructor_id,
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
    @instructorId,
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
    instructor_id = excluded.instructor_id,
    instructor = excluded.instructor,
    days = excluded.days,
    start_time = excluded.start_time,
    end_time = excluded.end_time,
    location = excluded.location,
    building_code = excluded.building_code,
    max_seats = excluded.max_seats,
    open_seats = excluded.open_seats
`);

const insertGradeSection = db.prepare(`
  INSERT INTO grade_sections (
    source_key,
    term,
    course_id,
    instructor_id,
    section_number,
    title_snapshot,
    grade_a,
    grade_b,
    grade_c,
    grade_d,
    grade_f,
    grade_p,
    grade_np,
    grade_w,
    grade_wf,
    grade_i,
    grade_pr,
    grade_npr,
    grade_z,
    grade_suppressed,
    other_grades_json,
    total_enroll
  ) VALUES (
    @sourceKey,
    @term,
    @courseId,
    @instructorId,
    @sectionNumber,
    @titleSnapshot,
    @gradeA,
    @gradeB,
    @gradeC,
    @gradeD,
    @gradeF,
    @gradeP,
    @gradeNP,
    @gradeW,
    @gradeWf,
    @gradeI,
    @gradePr,
    @gradeNpr,
    @gradeZ,
    @gradeSuppressed,
    @otherGradesJson,
    @totalEnroll
  )
  ON CONFLICT(source_key) DO UPDATE SET
    term = excluded.term,
    course_id = excluded.course_id,
    instructor_id = excluded.instructor_id,
    section_number = excluded.section_number,
    title_snapshot = excluded.title_snapshot,
    grade_a = excluded.grade_a,
    grade_b = excluded.grade_b,
    grade_c = excluded.grade_c,
    grade_d = excluded.grade_d,
    grade_f = excluded.grade_f,
    grade_p = excluded.grade_p,
    grade_np = excluded.grade_np,
    grade_w = excluded.grade_w,
    grade_wf = excluded.grade_wf,
    grade_i = excluded.grade_i,
    grade_pr = excluded.grade_pr,
    grade_npr = excluded.grade_npr,
    grade_z = excluded.grade_z,
    grade_suppressed = excluded.grade_suppressed,
    other_grades_json = excluded.other_grades_json,
    total_enroll = excluded.total_enroll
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

const toCourseRow = (rawCourseNumber: string, title?: string): CourseRow => {
  const { number, subject } = splitCourseNumber(rawCourseNumber);
  return {
    credits: 3,
    number,
    subject,
    title: title?.trim() || `${subject} ${number}`
  };
};

const getOrCreateCourseId = (course: CourseRow): number => {
  insertCourse.run(course);

  const selectedCourse = selectCourseId.get(course.subject, course.number) as
    | { id: number }
    | undefined;

  if (!selectedCourse) {
    throw new Error(`Missing course after insert: ${course.subject} ${course.number}`);
  }

  return selectedCourse.id;
};

const getOrCreateInstructorId = (rawName: string): number => {
  const parts = parseInstructorName(rawName);

  upsertInstructor.run({
    firstName: parts.firstName || null,
    lastName: parts.lastName || null,
    name: parts.displayName,
    normalizedName: parts.normalizedName
  });

  const instructor = selectInstructorId.get(parts.normalizedName) as
    | { id: number }
    | undefined;

  if (!instructor) {
    throw new Error(`Missing instructor after insert: ${parts.displayName}`);
  }

  return instructor.id;
};

const toSectionRow = (
  courseId: number,
  fields: string[],
  location: string
): SectionRow => {
  const instructor = fields[2].trim();

  return {
    buildingCode: parseBuildingCode(location),
    courseId,
    days: fields[5].trim(),
    endTime: fields[4].trim(),
    instructor,
    instructorId: getOrCreateInstructorId(instructor),
    location,
    maxSeats: 30,
    openSeats: 15,
    sectionCode: fields[1].trim(),
    startTime: fields[3].trim(),
    term: "2025FA"
  };
};

const numericGrade = (grades: Record<string, string | number>, key: string): number =>
  Math.round(Number(grades[key] ?? 0) || 0);

const toGradeSectionRow = (
  row: JeffGradeRow,
  courseId: number,
  instructorId: number
) => {
  const grades = row.grades ?? {};
  const otherGrades: Record<string, number> = {};

  for (const [key, value] of Object.entries(grades)) {
    if (!knownGradeKeys.has(key)) {
      const normalizedKey = key.trim() || "unknown";
      otherGrades[normalizedKey] = (otherGrades[normalizedKey] ?? 0) + Math.round(Number(value) || 0);
    }
  }

  const gradeA = numericGrade(grades, "A");
  const gradeB = numericGrade(grades, "B");
  const gradeC = numericGrade(grades, "C");
  const gradeD = numericGrade(grades, "D");
  const gradeF = numericGrade(grades, "F");
  const gradeP = numericGrade(grades, "P");
  const gradeNP = numericGrade(grades, "NP");
  const gradeW = numericGrade(grades, "W");
  const gradeWf = numericGrade(grades, "WF");
  const gradeI = numericGrade(grades, "I");
  const gradePr = numericGrade(grades, "PR");
  const gradeNpr = numericGrade(grades, "NPR");
  const gradeZ = numericGrade(grades, "Z");
  const gradeSuppressed = numericGrade(grades, "***");
  const otherTotal = Object.values(otherGrades).reduce((sum, count) => sum + count, 0);
  const totalEnroll =
    gradeA +
    gradeB +
    gradeC +
    gradeD +
    gradeF +
    gradeP +
    gradeNP +
    gradeW +
    gradeWf +
    gradeI +
    gradePr +
    gradeNpr +
    gradeZ +
    gradeSuppressed +
    otherTotal;

  return {
    courseId,
    gradeA,
    gradeB,
    gradeC,
    gradeD,
    gradeF,
    gradeI,
    gradeNP,
    gradeNpr,
    gradeP,
    gradePr,
    gradeSuppressed,
    gradeW,
    gradeWf,
    gradeZ,
    instructorId,
    otherGradesJson: JSON.stringify(otherGrades),
    sectionNumber: row.sect,
    sourceKey: [row.term, row.subj, row.num, row.sect, row.prof ?? "Staff", row.desc ?? ""].join("|"),
    term: row.term,
    titleSnapshot: row.desc?.trim() || `${row.subj} ${row.num}`,
    totalEnroll
  };
};

const seed = (): void => {
  const csv = fs.readFileSync(csvPath, "utf8");
  const rows = csv.trim().split("\n").slice(1);
  const gradeRows = JSON.parse(fs.readFileSync(gradeDistributionPath, "utf8")) as JeffGradeRow[];

  const seedTransaction = db.transaction(() => {
    db.exec("DELETE FROM grade_sections; DELETE FROM sections; DELETE FROM courses; DELETE FROM instructors;");

    for (const row of rows) {
      const fields = row.split(",");
      const location = fields.slice(6).join(",").trim();
      const courseId = getOrCreateCourseId(toCourseRow(fields[0]));
      insertSection.run(toSectionRow(courseId, fields, location));
    }

    for (const row of gradeRows) {
      const course = {
        credits: 3,
        number: row.num.trim().toUpperCase(),
        subject: row.subj.trim().toUpperCase(),
        title: row.desc?.trim() || `${row.subj} ${row.num}`
      };
      const courseId = getOrCreateCourseId(course);
      const instructorId = getOrCreateInstructorId(row.prof ?? "Staff");
      insertGradeSection.run(toGradeSectionRow(row, courseId, instructorId));
    }
  });

  seedTransaction();
  const uniqueGradeSections = db
    .prepare("SELECT COUNT(*) AS count FROM grade_sections")
    .get() as { count: number };
  console.log(`Seeded ${rows.length} schedule sections from ${path.basename(csvPath)}.`);
  console.log(
    `Seeded ${uniqueGradeSections.count} unique grade distribution sections from ${gradeRows.length} ${path.basename(gradeDistributionPath)} rows.`
  );
};

seed();
