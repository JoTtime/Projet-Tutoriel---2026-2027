import { Role } from './role.model';

/** One line of the audit log, as shown on the dashboards. */
export interface AuditEvent {
  at: string;
  actor: string;
  /** Translation key of the action (audit.action.*). */
  action: string;
  object: string;
  reason?: string;
  sensitive?: boolean;
}

/** Administrator dashboard: accounts, configuration of the schools, recent changes. */
export interface AdminDashboard {
  /** Active roles, with the name written by the school. */
  usersByRole: { role: Role; label: string; count: number }[];
  usersTotal: number;
  neverSignedIn: number;
  deactivated: number;
  /** The schools of the connected administrator (real). */
  schools: { code: string; name: string }[];
  /** null while the backend has no academic-year module: the screen then hides what depends on it. */
  academicYear: string | null;
  /** null while the backend has no rules module. */
  activeRules: number | null;
  /** Configuration steps of the schools (UC-04 to UC-07 and the PV templates). Empty until the backend serves them. */
  setup: { key: string; done: boolean; detail: string }[];
  /** Recent changes from the audit log. Empty until the backend serves the audit journal. */
  recent: AuditEvent[];
}

/** Auditor dashboard: what happened, who did it, and the sensitive changes. */
export interface AuditDashboard {
  /** Events per day, oldest first (30 days). */
  perDay: number[];
  total: number;
  byAction: { action: string; count: number }[];
  decisionsChanged: number;
  markCorrections: number;
  parameterChanges: number;
  closedDeliberations: number;
  sensitive: AuditEvent[];
}
