/**
 * MOCK data of the work pages (lists and PV) until their endpoints exist.
 */
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

/** Steps of a deliberation, in order (6 steps: the progress shows n of 6). */
export const DELIBERATION_STEPS = ['import', 'checks', 'rules', 'jury', 'resits', 'closure'] as const;
export type DeliberationStep = (typeof DELIBERATION_STEPS)[number];

export interface DeliberationRow {
  cohort: string;
  tag: string;
  school: string;
  /** Passing rule in plain words. */
  rule: string;
  /** Steps done, 0 to 6. */
  done: number;
}

export const MOCK_DELIBERATIONS: DeliberationRow[] = [
  { cohort: 'Level 1', tag: 'N1', school: 'SCH1', rule: 'Annual credits ≥ 45', done: 3 },
  { cohort: 'Level 2', tag: 'N2', school: 'SCH1', rule: 'Cumulative credits ≥ 120', done: 2 },
  { cohort: 'Level 4', tag: 'N4', school: 'SCH1', rule: 'No debt in Level 3', done: 0 },
  { cohort: 'Master, Level 4', tag: 'M4', school: 'SCH2', rule: 'Annual credits ≥ 45', done: 4 },
  { cohort: 'Licence, Level 1', tag: 'L1', school: 'SCH2', rule: 'Annual credits ≥ 45', done: 3 }
];

export interface DocumentRow {
  /** Translation key of the document type. */
  type: string;
  cohort: string;
  school: string;
  status: 'draft' | 'afterClosing';
  updatedAt: string | null;
}

export const MOCK_DOCUMENTS: DocumentRow[] = [
  { type: 'reports.doc.lists', cohort: 'Level 1', school: 'SCH1', status: 'draft', updatedAt: daysAgo(0.1) },
  { type: 'reports.doc.pv', cohort: 'Level 1', school: 'SCH1', status: 'afterClosing', updatedAt: null },
  { type: 'reports.doc.lists', cohort: 'Master, Level 4', school: 'SCH2', status: 'draft', updatedAt: daysAgo(2) },
  { type: 'reports.doc.pv', cohort: 'Master, Level 4', school: 'SCH2', status: 'afterClosing', updatedAt: null }
];
