/** One scalar field change computed from before/after JSON snapshots. */
export interface AuditFieldChange {
  field: string;
  before: string | null;
  after: string | null;
}

/** One immutable line of the audit log (PB-06). */
export interface AuditLogEntry {
  id: number;
  date: string;
  entity: string;
  entityId: number | null;
  action: string;
  actor: string | null;
  actorLogin: string | null;
  schoolCode: string | null;
  ipAddress: string | null;
  reason: string | null;
  sensitive: boolean;
  changes: AuditFieldChange[];
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface AuditPage {
  entries: AuditLogEntry[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AuditActionCount {
  action: string;
  count: number;
}

export interface AuditSummary {
  total: number;
  last7Days: number;
  sensitiveCount: number;
  securityViolations: number;
  activeActors: number;
  perDay: number[];
  byAction: AuditActionCount[];
  actions: string[];
  entities: string[];
  recentSensitive: AuditLogEntry[];
}

export interface AuditQuery {
  q?: string;
  action?: string;
  entity?: string;
  school?: string;
  from?: string;
  to?: string;
  sensitive?: boolean;
  page: number;
  size: number;
}
