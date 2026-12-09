import { DecisionState } from './decision-state.model';

export interface SessionSummary {
  id: number;
  /** Short tag shown in the header, e.g. "N1". */
  tag: string;
  programme: string;
  level: string;
  cycle: string;
  schoolName: string;
  academicYear: string;
  chairName: string;
}

export type StepStatus = 'done' | 'current' | 'todo';

export interface DeliberationStep {
  /** Translation key of the step (dash.step.*). */
  label: string;
  status: StepStatus;
  detail?: string;
}

/** Validation parameters of the deliberation used by the dashboard (copied from the school defaults). */
export interface DeliberationThresholds {
  annualCredits: number;
  admissionThreshold: number;
  exceptionalThreshold: number;
}

export interface BorderlineFile {
  studentId: string;
  fullName: string;
  annualCredits: number;
  resitUnit: string;
  resitDetail: string;
  resitClosesGap: boolean;
}

export interface OtherDeliberation {
  id: number;
  title: string;
  rule: string;
  stepsDone: number;
}

export interface DeliberationDashboard {
  session: SessionSummary;
  ruleVersion: string;
  steps: DeliberationStep[];
  thresholds: DeliberationThresholds;
  totalStudents: number;
  recordsVerified: boolean;
  borderlineCount: number;
  borderlineUndecided: number;
  decisionsMade: number;
  blockedForDebt: number;
  /** Number of students per annual-credit value, from creditAxisStart to annualCredits. */
  creditAxisStart: number;
  creditHistogram: number[];
  proposedOutcomes: { state: DecisionState; count: number }[];
  borderlineFiles: BorderlineFile[];
  otherDeliberations: OtherDeliberation[];
}
