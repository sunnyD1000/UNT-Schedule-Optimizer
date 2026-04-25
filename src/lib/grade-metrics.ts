export const gradeBucketColumns = [
  "grade_a",
  "grade_b",
  "grade_c",
  "grade_d",
  "grade_f",
  "grade_p",
  "grade_np",
  "grade_w",
  "grade_wf",
  "grade_i",
  "grade_pr",
  "grade_npr",
  "grade_z",
  "grade_suppressed"
] as const;

export type GradeBucketColumn = (typeof gradeBucketColumns)[number];

export type GradeAggregate = Record<GradeBucketColumn, number> & {
  total_enroll: number;
};

export const emptyGradeAggregate = (): GradeAggregate => ({
  grade_a: 0,
  grade_b: 0,
  grade_c: 0,
  grade_d: 0,
  grade_f: 0,
  grade_p: 0,
  grade_np: 0,
  grade_w: 0,
  grade_wf: 0,
  grade_i: 0,
  grade_pr: 0,
  grade_npr: 0,
  grade_z: 0,
  grade_suppressed: 0,
  total_enroll: 0
});

export const calculateGpa = (grades: Pick<
  GradeAggregate,
  "grade_a" | "grade_b" | "grade_c" | "grade_d" | "grade_f"
>): number | null => {
  const gradedTotal =
    grades.grade_a + grades.grade_b + grades.grade_c + grades.grade_d + grades.grade_f;

  if (gradedTotal === 0) {
    return null;
  }

  const points =
    grades.grade_a * 4 +
    grades.grade_b * 3 +
    grades.grade_c * 2 +
    grades.grade_d;

  return Math.round((points / gradedTotal) * 100) / 100;
};
