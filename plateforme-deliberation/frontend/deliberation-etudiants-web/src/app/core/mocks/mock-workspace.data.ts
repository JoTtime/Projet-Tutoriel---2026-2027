/**
 * MOCK data of the work pages (deliberations, lists and PV) until their endpoints exist.
 * Coherent with the dashboard mocks (N1 in jury review, the N1 lists in draft).
 */
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

/** Steps of a deliberation, in order (6 steps: the progress shows n of 6). */
export const DELIBERATION_STEPS = ['import', 'checks', 'rules', 'jury', 'resits', 'closure'] as const;
export type DeliberationStep = (typeof DELIBERATION_STEPS)[number];

export interface DeliberationRow {
  cohort: string;
  tag: string;
  school: 'SJI' | 'SJM';
  /** Passing rule in plain words. */
  rule: string;
  /** Steps done, 0 to 6. */
  done: number;
}

export const MOCK_DELIBERATIONS: DeliberationRow[] = [
  { cohort: 'Engineering, Level 1', tag: 'N1', school: 'SJI', rule: 'Annual credits ≥ 45', done: 3 },
  { cohort: 'Engineering, Level 2', tag: 'N2', school: 'SJI', rule: 'Cumulative credits ≥ 120', done: 2 },
  { cohort: 'Engineering, Level 4', tag: 'N4', school: 'SJI', rule: 'No debt in Level 3', done: 0 },
  { cohort: 'SJM · Master, Level 4', tag: 'M4', school: 'SJM', rule: 'Annual credits ≥ 45', done: 4 },
  { cohort: 'SJM · Licence, Level 1', tag: 'L1', school: 'SJM', rule: 'Annual credits ≥ 45', done: 3 }
];

export interface DocumentRow {
  /** Translation key of the document type. */
  type: string;
  cohort: string;
  school: 'SJI' | 'SJM';
  status: 'draft' | 'afterClosing';
  updatedAt: string | null;
}

export const MOCK_DOCUMENTS: DocumentRow[] = [
  { type: 'reports.doc.lists', cohort: 'Engineering, Level 1', school: 'SJI', status: 'draft', updatedAt: daysAgo(0.1) },
  { type: 'reports.doc.pv', cohort: 'Engineering, Level 1', school: 'SJI', status: 'afterClosing', updatedAt: null },
  { type: 'reports.doc.lists', cohort: 'SJM · Master, Level 4', school: 'SJM', status: 'draft', updatedAt: daysAgo(2) },
  { type: 'reports.doc.pv', cohort: 'SJM · Master, Level 4', school: 'SJM', status: 'afterClosing', updatedAt: null }
];
