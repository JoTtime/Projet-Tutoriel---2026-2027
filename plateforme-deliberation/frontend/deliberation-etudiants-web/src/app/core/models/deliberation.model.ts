/** Lifecycle statuses of a deliberation session (Product Backlog v5, README §7). */
export type DeliberationStatus =
  | 'OUVERTE'
  | 'PRE_DELIBEREE'
  | 'EN_RATTRAPAGE'
  | 'CLOTUREE'
  | 'ROUVERTE'
  | 'ARCHIVEE';

export type JuryRole = 'PRESIDENT' | 'MEMBRE';

export interface RuleSummary {
  id: number;
  code: string;
  version: number;
  label: string;
}

export interface JuryMember {
  userId: number;
  lastName: string;
  firstName: string;
  email: string | null;
  role: JuryRole;
  appointedAt: string;
}

export interface DeliberationSession {
  id: number;
  academicYearId: number;
  academicYearLabel: string;
  schoolCode: string;
  cycleId: number;
  cycleCode: string;
  cycleLabel: string;
  programmeId: number;
  programmeLabel: string;
  specialisationLabel: string | null;
  classId: number | null;
  classLabel: string | null;
  level: number;
  status: DeliberationStatus;
  rule: RuleSummary | null;
  chair: JuryMember | null;
  members: JuryMember[];
  createdBy: string | null;
  createdAt: string;
}

export interface CohortOption {
  classId: number;
  classLabel: string;
  schoolCode: string;
  cycleId: number;
  cycleCode: string;
  cycleLabel: string;
  programmeId: number | null;
  programmeLabel: string | null;
  specialisationLabel: string | null;
  level: number;
  sessionId: number | null;
  sessionStatus: DeliberationStatus | null;
  activeRule: RuleSummary | null;
}

export interface EligibleJuryUser {
  id: number;
  lastName: string;
  firstName: string;
  email: string | null;
  roles: string[];
  canChair: boolean;
}

export interface OpenDeliberationDraft {
  academicYearId: number;
  classId: number;
  chairId: number;
  memberIds: number[];
  reason?: string;
}

export interface UpdateJuryDraft {
  chairId: number;
  memberIds: number[];
  reason?: string;
}

export interface DeliberationHistoryEntry {
  id: number;
  at: string;
  object: string;
  objectId: number | null;
  action: string;
  author: string | null;
  reason: string | null;
  changes: { field: string; before: string | null; after: string | null }[];
}
