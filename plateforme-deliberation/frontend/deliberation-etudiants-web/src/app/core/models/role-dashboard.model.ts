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
  usersByRole: { role: Role; count: number }[];
  usersTotal: number;
  neverSignedIn: number;
  deactivated: number;
  schools: { code: string; name: string }[];
  academicYear: string;
  activeRules: number;
  /** Configuration steps of the schools (UC-04 to UC-07 and the PV templates). */
  setup: { key: string; done: boolean; detail: string }[];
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
