import { db } from "../db/database.js";
import { parseInstructorName } from "./names.js";
import { getRmpProfileUrl, searchProfessor, type RmpProfessor, type RmpTag } from "./rmp.js";

const RMP_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14;
const RMP_MISS_TTL_MS = 1000 * 60 * 60 * 24 * 3;

export type InstructorRmpRow = {
  first_name: string | null;
  id: number;
  last_name: string | null;
  name: string;
  rmp_department: string | null;
  rmp_difficulty: number | null;
  rmp_legacy_id: number | null;
  rmp_not_found_at: string | null;
  rmp_num_ratings: number | null;
  rmp_rating: number | null;
  rmp_source: string | null;
  rmp_tags_json: string | null;
  rmp_updated_at: string | null;
  rmp_would_take_again: number | null;
};

export type RmpPayload = {
  rmpDepartment: string | null;
  rmpDifficulty: number | null;
  rmpNumRatings: number | null;
  rmpProfileUrl: string | null;
  rmpRating: number | null;
  rmpSource: string | null;
  rmpTags: RmpTag[];
  rmpUpdatedAt: string | null;
  rmpWouldTakeAgain: number | null;
};

const upsertRmp = db.prepare(`
  UPDATE instructors
  SET
    rmp_rating = @rating,
    rmp_legacy_id = @legacyId,
    rmp_difficulty = @difficulty,
    rmp_num_ratings = @numRatings,
    rmp_would_take_again = @wouldTakeAgain,
    rmp_department = @department,
    rmp_tags_json = @tagsJson,
    rmp_source = @source,
    rmp_updated_at = @updatedAt,
    rmp_not_found_at = NULL
  WHERE id = @id
`);

const markNoRmpMatch = db.prepare(`
  UPDATE instructors
  SET
    rmp_rating = CASE WHEN rmp_legacy_id IS NULL THEN NULL ELSE rmp_rating END,
    rmp_source = CASE WHEN rmp_legacy_id IS NULL THEN NULL ELSE rmp_source END,
    rmp_updated_at = CASE WHEN rmp_legacy_id IS NULL THEN NULL ELSE rmp_updated_at END,
    rmp_not_found_at = @checkedAt
  WHERE id = @id
`);

const selectInstructor = db.prepare("SELECT * FROM instructors WHERE id = ?");

const parseDate = (value: string | null): number => {
  if (!value) return 0;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const hasFreshRmpCache = (instructor: InstructorRmpRow, now: number): boolean =>
  instructor.rmp_legacy_id !== null &&
  instructor.rmp_rating !== null &&
  now - parseDate(instructor.rmp_updated_at) < RMP_CACHE_TTL_MS;

const hasFreshMiss = (instructor: InstructorRmpRow, now: number): boolean =>
  instructor.rmp_legacy_id === null &&
  now - parseDate(instructor.rmp_not_found_at) < RMP_MISS_TTL_MS;

const nameParts = (instructor: InstructorRmpRow) => {
  if (instructor.first_name || instructor.last_name) {
    return {
      firstName: instructor.first_name ?? "",
      lastName: instructor.last_name ?? ""
    };
  }

  const parsed = parseInstructorName(instructor.name);
  return {
    firstName: parsed.firstName,
    lastName: parsed.lastName
  };
};

const toUpdateParams = (id: number, professor: RmpProfessor, updatedAt: string) => ({
  department: professor.department || null,
  difficulty: professor.avgDifficulty,
  id,
  legacyId: professor.legacyId,
  numRatings: professor.numRatings,
  rating: professor.avgRating,
  source: getRmpProfileUrl(professor.legacyId),
  tagsJson: JSON.stringify(professor.tags),
  updatedAt,
  wouldTakeAgain: professor.wouldTakeAgainPercent
});

const selectInstructorById = (id: number): InstructorRmpRow | undefined =>
  selectInstructor.get(id) as InstructorRmpRow | undefined;

export const refreshInstructorRmp = async (instructor: InstructorRmpRow): Promise<InstructorRmpRow> => {
  const now = Date.now();

  if (hasFreshRmpCache(instructor, now) || hasFreshMiss(instructor, now)) {
    return instructor;
  }

  const { firstName, lastName } = nameParts(instructor);
  if (!lastName || lastName.toLowerCase() === "staff") {
    return instructor;
  }

  try {
    const professor = await searchProfessor(firstName, lastName);
    const checkedAt = new Date().toISOString();

    if (!professor) {
      markNoRmpMatch.run({ checkedAt, id: instructor.id });
    } else {
      upsertRmp.run(toUpdateParams(instructor.id, professor, checkedAt));
    }

    return selectInstructorById(instructor.id) ?? instructor;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`RMP lookup failed for ${instructor.name}: ${message}`);
    return instructor;
  }
};

export const refreshInstructorsRmp = async (instructors: InstructorRmpRow[]): Promise<void> => {
  const unique = new Map<number, InstructorRmpRow>();
  for (const instructor of instructors) {
    unique.set(instructor.id, instructor);
  }

  for (const instructor of unique.values()) {
    await refreshInstructorRmp(instructor);
  }
};

export const parseRmpTags = (raw: string | null): RmpTag[] => {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((entry): entry is RmpTag => {
      if (!entry || typeof entry !== "object") return false;
      const record = entry as Record<string, unknown>;
      return typeof record.tagName === "string" && typeof record.tagCount === "number";
    });
  } catch {
    return [];
  }
};

export const rmpPayload = (instructor: InstructorRmpRow): RmpPayload => ({
  rmpDepartment: instructor.rmp_department,
  rmpDifficulty: instructor.rmp_difficulty,
  rmpNumRatings: instructor.rmp_num_ratings,
  rmpProfileUrl: instructor.rmp_legacy_id ? getRmpProfileUrl(instructor.rmp_legacy_id) : null,
  rmpRating: instructor.rmp_rating,
  rmpSource: instructor.rmp_source,
  rmpTags: parseRmpTags(instructor.rmp_tags_json),
  rmpUpdatedAt: instructor.rmp_updated_at,
  rmpWouldTakeAgain: instructor.rmp_would_take_again
});
