/** Status of an academic year (UC-04). It only moves forward: planned, open, closed, archived. */
export type YearStatus = 'PLANIFIEE' | 'OUVERTE' | 'CLOTUREE' | 'ARCHIVEE';

/** Order of the statuses, for the filters of the list. */
export const YEAR_STATUSES: YearStatus[] = ['PLANIFIEE', 'OUVERTE', 'CLOTUREE', 'ARCHIVEE'];

/** A semester of a year: rank 1 or 2. Dates are ISO days (2026-10-01), or null when not set yet. */
export interface Semester {
  id: number;
  rank: 1 | 2;
  label: string;
  start: string | null;
  end: string | null;
}

/** An academic year, shared by SJI and SJM, with its two semesters. Dates are ISO days. */
export interface AcademicYear {
  id: number;
  label: string;
  start: string;
  end: string;
  status: YearStatus;
  semesters: Semester[];
}

export interface SemesterDraft {
  rank: 1 | 2;
  label: string;
  start: string | null;
  end: string | null;
}

/** Creation or edit of a year. Semesters are only sent when editing. The reason goes to the audit log. */
export interface AcademicYearDraft {
  label: string;
  start: string;
  end: string;
  semesters?: SemesterDraft[];
  reason?: string;
}

/** Status changes the Administrator can ask for. */
export type YearTransition = 'OUVERTE' | 'CLOTUREE' | 'ARCHIVEE';

/** What a year holds, counted by the backend (GET /academic-years/{id}/content). */
export interface YearContent {
  enrolments: number;
  classes: number;
  courses: number;
  marks: number;
  /** Deliberations of the year by status (PREPARATION, CLOTUREE...). */
  deliberations: Record<string, number>;
  /** Enrolled students who repeat their level. */
  repeaters: number;
  /** Enrolments by school code (SJI, SJM). */
  bySchool: Record<string, number>;
  /** Enrolments by level (1 to 5). */
  byLevel: Record<string, number>;
}

/** One line of the history of a year or of one of its semesters (audit log). */
export interface YearHistoryEntry {
  id: number;
  at: string;
  /** 'AnneeAcademique' or 'Semestre'. */
  object: string;
  objectId: number | null;
  action: string;
  author: string | null;
  reason: string | null;
  changes: { field: string; before: string | null; after: string | null }[];
}
