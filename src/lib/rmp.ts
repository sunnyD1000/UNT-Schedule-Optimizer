import {
  cleanNameToken,
  firstNameAliases,
  firstNamesMatch,
  lastNamesMatch,
  primaryFirstName
} from "./names.js";

const RMP_GRAPHQL_URL = "https://www.ratemyprofessors.com/graphql";
const UNT_SCHOOL_ID = "U2Nob29sLTEyNTI=";
const RMP_TIMEOUT_MS = 5000;

export type RmpTag = {
  tagCount: number;
  tagName: string;
};

export type RmpProfessor = {
  avgDifficulty: number;
  avgRating: number;
  department: string;
  firstName: string;
  id: string;
  lastName: string;
  legacyId: number;
  numRatings: number;
  tags: RmpTag[];
  wouldTakeAgainPercent: number;
};

type RmpSchoolNode = {
  id?: unknown;
};

type RmpTeacherNode = {
  avgDifficulty?: unknown;
  avgRating?: unknown;
  department?: unknown;
  firstName?: unknown;
  id?: unknown;
  lastName?: unknown;
  legacyId?: unknown;
  numRatings?: unknown;
  school?: RmpSchoolNode;
  teacherRatingTags?: unknown;
  wouldTakeAgainPercent?: unknown;
};

type RmpTeacherEdge = {
  node?: RmpTeacherNode;
};

type RmpSearchResponse = {
  data?: {
    newSearch?: {
      teachers?: {
        edges?: RmpTeacherEdge[];
      };
    };
  };
};

const SEARCH_QUERY = `
query TeacherSearchQuery($query: TeacherSearchQuery!) {
  newSearch {
    teachers(query: $query) {
      edges {
        node {
          id
          legacyId
          firstName
          lastName
          avgRating
          avgDifficulty
          numRatings
          wouldTakeAgainPercent
          department
          school {
            id
          }
          teacherRatingTags {
            tagName
            tagCount
          }
        }
      }
    }
  }
}
`;

const numericValue = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const stringValue = (value: unknown): string => (typeof value === "string" ? value : "");

const tagList = (value: unknown): RmpTag[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const record = entry as Record<string, unknown>;
      const tagName = stringValue(record.tagName).trim();
      const tagCount = Math.max(0, Math.round(numericValue(record.tagCount)));
      return tagName ? { tagCount, tagName } : null;
    })
    .filter((entry): entry is RmpTag => entry !== null);
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const nodeToProfessor = (node: RmpTeacherNode): RmpProfessor => ({
  avgDifficulty: clamp(numericValue(node.avgDifficulty), 0, 5),
  avgRating: clamp(numericValue(node.avgRating), 0, 5),
  department: stringValue(node.department),
  firstName: stringValue(node.firstName),
  id: stringValue(node.id),
  lastName: stringValue(node.lastName),
  legacyId: Math.round(numericValue(node.legacyId)),
  numRatings: Math.max(0, Math.round(numericValue(node.numRatings))),
  tags: tagList(node.teacherRatingTags),
  wouldTakeAgainPercent: clamp(numericValue(node.wouldTakeAgainPercent, -1), -1, 100)
});

const rmpSearch = async (text: string): Promise<RmpTeacherEdge[]> => {
  const response = await fetch(RMP_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: "Basic dGVzdDp0ZXN0",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      query: SEARCH_QUERY,
      variables: {
        query: {
          schoolID: UNT_SCHOOL_ID,
          text
        }
      }
    }),
    signal: AbortSignal.timeout(RMP_TIMEOUT_MS)
  });

  if (!response.ok) {
    throw new Error(`RateMyProfessors returned ${response.status}`);
  }

  const data = (await response.json()) as RmpSearchResponse;
  return data.data?.newSearch?.teachers?.edges ?? [];
};

const bestMatch = (
  edges: RmpTeacherEdge[],
  expectedFirst: string,
  expectedLast: string
): RmpProfessor | null => {
  if (edges.length === 0) return null;

  for (const edge of edges) {
    const professor = edge.node;
    if (!professor) continue;

    if (
      professor.school?.id === UNT_SCHOOL_ID &&
      lastNamesMatch(stringValue(professor.lastName), expectedLast) &&
      firstNamesMatch(stringValue(professor.firstName), expectedFirst)
    ) {
      return nodeToProfessor(professor);
    }
  }

  for (const edge of edges) {
    const professor = edge.node;
    if (!professor) continue;

    if (
      professor.school?.id === UNT_SCHOOL_ID &&
      lastNamesMatch(stringValue(professor.lastName), expectedLast)
    ) {
      return nodeToProfessor(professor);
    }
  }

  return null;
};

export const searchProfessor = async (
  firstName: string,
  lastName: string
): Promise<RmpProfessor | null> => {
  const cleanFirst = primaryFirstName(firstName);
  const cleanLast = cleanNameToken(lastName);

  if (!cleanLast || cleanLast === "staff") return null;

  const searches = new Set<string>();
  searches.add(cleanFirst ? `${cleanFirst} ${cleanLast}` : cleanLast);

  for (const alias of firstNameAliases(cleanFirst)) {
    searches.add(`${alias} ${cleanLast}`);
  }

  searches.add(cleanLast);

  for (const searchText of searches) {
    const edges = await rmpSearch(searchText);
    const match = bestMatch(edges, firstName, lastName);
    if (match) return match;
  }

  return null;
};

export const getRmpProfileUrl = (legacyId: number): string =>
  `https://www.ratemyprofessors.com/professor/${legacyId}`;
