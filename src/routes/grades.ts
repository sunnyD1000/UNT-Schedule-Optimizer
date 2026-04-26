import { Router } from "express";

import { db } from "../db/database.js";
import { calculateGpa, emptyGradeAggregate, gradeBucketColumns, type GradeAggregate } from "../lib/grade-metrics.js";
import {
  refreshInstructorRmp,
  refreshInstructorsRmp,
  rmpPayload,
  type InstructorRmpRow
} from "../lib/rmp-cache.js";

const router = Router();

type CourseRow = {
  credits: number;
  description: string | null;
  id: number;
  number: string;
  subject: string;
  title: string;
};

type GradeSectionRow = GradeAggregate & {
  course_id: number;
  course_number: string;
  course_subject: string;
  course_title: string;
  id: number;
  instructor_first_name: string | null;
  instructor_id: number;
  instructor_last_name: string | null;
  instructor_name: string;
  instructor_rmp_department: string | null;
  instructor_rmp_difficulty: number | null;
  instructor_rmp_legacy_id: number | null;
  instructor_rmp_not_found_at: string | null;
  instructor_rmp_num_ratings: number | null;
  instructor_rmp_rating: number | null;
  instructor_rmp_source: string | null;
  instructor_rmp_tags_json: string | null;
  instructor_rmp_updated_at: string | null;
  instructor_rmp_would_take_again: number | null;
  other_grades_json: string;
  section_number: string;
  term: string;
  title_snapshot: string;
};

const gradeSelect = `
  gs.id,
  gs.term,
  gs.section_number,
  gs.title_snapshot,
  gs.course_id,
  gs.instructor_id,
  gs.grade_a,
  gs.grade_b,
  gs.grade_c,
  gs.grade_d,
  gs.grade_f,
  gs.grade_p,
  gs.grade_np,
  gs.grade_w,
  gs.grade_wf,
  gs.grade_i,
  gs.grade_pr,
  gs.grade_npr,
  gs.grade_z,
  gs.grade_suppressed,
  gs.other_grades_json,
  gs.total_enroll,
  c.subject AS course_subject,
  c.number AS course_number,
  c.title AS course_title,
  i.name AS instructor_name,
  i.first_name AS instructor_first_name,
  i.last_name AS instructor_last_name,
  i.rmp_rating AS instructor_rmp_rating,
  i.rmp_legacy_id AS instructor_rmp_legacy_id,
  i.rmp_difficulty AS instructor_rmp_difficulty,
  i.rmp_num_ratings AS instructor_rmp_num_ratings,
  i.rmp_would_take_again AS instructor_rmp_would_take_again,
  i.rmp_department AS instructor_rmp_department,
  i.rmp_tags_json AS instructor_rmp_tags_json,
  i.rmp_source AS instructor_rmp_source,
  i.rmp_updated_at AS instructor_rmp_updated_at,
  i.rmp_not_found_at AS instructor_rmp_not_found_at
`;

const gradeSectionsByCourse = db.prepare(`
  SELECT ${gradeSelect}
  FROM grade_sections gs
  INNER JOIN courses c ON c.id = gs.course_id
  INNER JOIN instructors i ON i.id = gs.instructor_id
  WHERE gs.course_id = ?
`);

const gradeSectionsByInstructor = db.prepare(`
  SELECT ${gradeSelect}
  FROM grade_sections gs
  INNER JOIN courses c ON c.id = gs.course_id
  INNER JOIN instructors i ON i.id = gs.instructor_id
  WHERE gs.instructor_id = ?
`);

const selectGradeSectionsByCourse = (courseId: number): GradeSectionRow[] =>
  gradeSectionsByCourse.all(courseId) as GradeSectionRow[];

const selectGradeSectionsByInstructor = (instructorId: number): GradeSectionRow[] =>
  gradeSectionsByInstructor.all(instructorId) as GradeSectionRow[];

const appendSectionGroup = (
  groups: Map<number, GradeSectionRow[]>,
  key: number,
  section: GradeSectionRow
): void => {
  const group = groups.get(key);
  if (group) {
    group.push(section);
  } else {
    groups.set(key, [section]);
  }
};

const parseOtherGrades = (raw: string): Record<string, number> => {
  try {
    return JSON.parse(raw) as Record<string, number>;
  } catch {
    return {};
  }
};

const toGradeData = (row: GradeAggregate) => ({
  gradeA: row.grade_a,
  gradeB: row.grade_b,
  gradeC: row.grade_c,
  gradeD: row.grade_d,
  gradeF: row.grade_f,
  gradeP: row.grade_p,
  gradeNP: row.grade_np,
  gradeW: row.grade_w,
  gradeWF: row.grade_wf,
  gradeI: row.grade_i,
  gradePR: row.grade_pr,
  gradeNPR: row.grade_npr,
  gradeZ: row.grade_z,
  gradeSuppressed: row.grade_suppressed,
  totalEnroll: row.total_enroll
});

const aggregateSections = (sections: GradeSectionRow[]): GradeAggregate => {
  const aggregate = emptyGradeAggregate();

  for (const section of sections) {
    for (const bucket of gradeBucketColumns) {
      aggregate[bucket] += section[bucket];
    }
    aggregate.total_enroll += section.total_enroll;
  }

  return aggregate;
};

const termRank = (term: string): number => {
  const [yearRaw, seasonRaw = ""] = term.split(" ");
  const season = seasonRaw.toLowerCase();
  const seasonRank = season === "fall" ? 3 : season === "summer" ? 2 : season === "spring" ? 1 : 0;
  return (Number(yearRaw) || 0) * 10 + seasonRank;
};

const sortGradeSections = (sections: GradeSectionRow[]): GradeSectionRow[] =>
  [...sections].sort((a, b) => {
    const termDelta = termRank(b.term) - termRank(a.term);
    if (termDelta !== 0) return termDelta;
    return a.section_number.localeCompare(b.section_number);
  });

const courseTitle = (course: CourseRow, sections: GradeSectionRow[]): string => {
  const codeTitle = `${course.subject} ${course.number}`;
  if (course.title && course.title !== codeTitle) {
    return course.title;
  }
  return sections[0]?.title_snapshot ?? course.title;
};

const instructorFromSection = (section: GradeSectionRow): InstructorRmpRow => ({
  first_name: section.instructor_first_name,
  id: section.instructor_id,
  last_name: section.instructor_last_name,
  name: section.instructor_name,
  rmp_department: section.instructor_rmp_department,
  rmp_difficulty: section.instructor_rmp_difficulty,
  rmp_legacy_id: section.instructor_rmp_legacy_id,
  rmp_not_found_at: section.instructor_rmp_not_found_at,
  rmp_num_ratings: section.instructor_rmp_num_ratings,
  rmp_rating: section.instructor_rmp_rating,
  rmp_source: section.instructor_rmp_source,
  rmp_tags_json: section.instructor_rmp_tags_json,
  rmp_updated_at: section.instructor_rmp_updated_at,
  rmp_would_take_again: section.instructor_rmp_would_take_again
});

const sectionPayload = (section: GradeSectionRow) => ({
  id: section.id,
  term: section.term,
  sectionNumber: section.section_number,
  title: section.title_snapshot,
  course: {
    id: section.course_id,
    subject: section.course_subject,
    number: section.course_number,
    title: section.course_title
  },
  instructor: {
    id: section.instructor_id,
    name: section.instructor_name,
    firstName: section.instructor_first_name,
    lastName: section.instructor_last_name,
    ...rmpPayload(instructorFromSection(section))
  },
  grades: toGradeData(section),
  otherGrades: parseOtherGrades(section.other_grades_json),
  gpa: calculateGpa(section)
});

const instructorSummaryPayload = (sections: GradeSectionRow[]) => {
  const grouped = new Map<number, GradeSectionRow[]>();
  for (const section of sections) {
    appendSectionGroup(grouped, section.instructor_id, section);
  }

  return [...grouped.values()]
    .map((group) => {
      const first = group[0];
      const aggregate = aggregateSections(group);
      return {
        id: first.instructor_id,
        name: first.instructor_name,
        firstName: first.instructor_first_name,
        lastName: first.instructor_last_name,
        ...rmpPayload(instructorFromSection(first)),
        sectionCount: group.length,
        totalEnroll: aggregate.total_enroll,
        gpa: calculateGpa(aggregate)
      };
    })
    .sort((a, b) => (b.rmpRating ?? 0) - (a.rmpRating ?? 0) || a.name.localeCompare(b.name));
};

router.get("/search", (request, response) => {
  const q = typeof request.query.q === "string" ? request.query.q.trim() : "";

  if (q.length < 2) {
    response.json({ courses: [], instructors: [] });
    return;
  }

  const like = `%${q}%`;
  const codeLike = `%${q.replace(/\s+/g, "")}%`;

  const courses = db
    .prepare(`
      SELECT
        c.id,
        c.subject,
        c.number,
        CASE
          WHEN c.title = c.subject || ' ' || c.number THEN COALESCE(MIN(gs.title_snapshot), c.title)
          ELSE c.title
        END AS title,
        COUNT(gs.id) AS section_count,
        SUM(gs.total_enroll) AS total_enroll
      FROM courses c
      LEFT JOIN grade_sections gs ON gs.course_id = c.id
      WHERE
        c.subject LIKE ?
        OR c.number LIKE ?
        OR c.title LIKE ?
        OR (c.subject || c.number) LIKE ?
        OR gs.title_snapshot LIKE ?
      GROUP BY c.id
      ORDER BY c.subject, c.number
      LIMIT 12
    `)
    .all(like, like, like, codeLike, like);

  const instructors = db
    .prepare(`
      SELECT
        i.id,
        i.name,
        i.first_name,
        i.last_name,
        i.rmp_rating,
        COUNT(gs.id) AS section_count,
        SUM(gs.total_enroll) AS total_enroll
      FROM instructors i
      LEFT JOIN grade_sections gs ON gs.instructor_id = i.id
      WHERE i.name LIKE ? OR i.first_name LIKE ? OR i.last_name LIKE ?
      GROUP BY i.id
      ORDER BY section_count DESC, i.name
      LIMIT 12
    `)
    .all(like, like, like);

  response.json({ courses, instructors });
});

router.get("/courses/:subject/:number", async (request, response, next) => {
  const subject = request.params.subject.toUpperCase();
  const number = request.params.number.toUpperCase();
  const course = db
    .prepare("SELECT * FROM courses WHERE subject = ? AND number = ?")
    .get(subject, number) as CourseRow | undefined;

  if (!course) {
    response.status(404).json({ error: "Course not found" });
    return;
  }

  try {
    const initialSections = selectGradeSectionsByCourse(course.id);
    await refreshInstructorsRmp(initialSections.map(instructorFromSection));

    const sections = sortGradeSections(selectGradeSectionsByCourse(course.id));
    const aggregate = aggregateSections(sections);

    response.json({
      course: {
        id: course.id,
        subject: course.subject,
        number: course.number,
        title: courseTitle(course, sections),
        credits: course.credits,
        description: course.description
      },
      aggregate: {
        grades: toGradeData(aggregate),
        gpa: calculateGpa(aggregate)
      },
      terms: [...new Set(sections.map((section) => section.term))].sort((a, b) => termRank(b) - termRank(a)),
      instructors: instructorSummaryPayload(sections),
      sections: sections.map(sectionPayload)
    });
  } catch (error) {
    next(error);
  }
});

router.get("/instructors/:id", async (request, response, next) => {
  const id = Number(request.params.id);

  if (!Number.isInteger(id)) {
    response.status(400).json({ error: "Invalid instructor ID" });
    return;
  }

  const instructor = db
    .prepare("SELECT * FROM instructors WHERE id = ?")
    .get(id) as InstructorRmpRow | undefined;

  if (!instructor) {
    response.status(404).json({ error: "Instructor not found" });
    return;
  }

  try {
    const hydratedInstructor = await refreshInstructorRmp(instructor);
    const rows = selectGradeSectionsByInstructor(id);
    const sections = sortGradeSections(rows);
    const aggregate = aggregateSections(sections);
    const courseGroups = new Map<number, GradeSectionRow[]>();

    for (const section of sections) {
      appendSectionGroup(courseGroups, section.course_id, section);
    }

    response.json({
      instructor: {
        id: hydratedInstructor.id,
        name: hydratedInstructor.name,
        firstName: hydratedInstructor.first_name,
        lastName: hydratedInstructor.last_name,
        ...rmpPayload(hydratedInstructor)
      },
      aggregate: {
        grades: toGradeData(aggregate),
        gpa: calculateGpa(aggregate)
      },
      terms: [...new Set(sections.map((section) => section.term))].sort((a, b) => termRank(b) - termRank(a)),
      courseGroups: [...courseGroups.values()].map((group) => {
        const first = group[0];
        const groupAggregate = aggregateSections(group);
        return {
          course: {
            id: first.course_id,
            subject: first.course_subject,
            number: first.course_number,
            title: first.course_title
          },
          sectionCount: group.length,
          totalEnroll: groupAggregate.total_enroll,
          gpa: calculateGpa(groupAggregate),
          grades: toGradeData(groupAggregate),
          sections: group.map(sectionPayload)
        };
      }),
      sections: sections.map(sectionPayload)
    });
  } catch (error) {
    next(error);
  }
});

export default router;
