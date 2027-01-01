import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, delay, forkJoin, map, of } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { AdminDashboard, AuditDashboard, AuditEvent } from '../models/role-dashboard.model';
import { AuditApi } from './audit.api';
import { RoleApi } from './role.api';

/**
 * Dashboards of the Administrator and of the Auditor (the Academic Officer uses DashboardApi).
 * Both dashboards read real backend endpoints: GET /api/v1/dashboard and GET /api/v1/audit/summary (PB-06).
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpRoleDashboardApi) })
export abstract class RoleDashboardApi {
  abstract admin(): Observable<AdminDashboard>;
  abstract audit(): Observable<AuditDashboard>;
}

/** Exact shape of the part of GET /api/v1/dashboard used here (backend DashboardResponse, stats of an administrator). */
interface BackendDashboard {
  stats?: {
    totalUsers?: number;
    activeUsers?: number;
    inactiveUsers?: number;
    neverSignedIn?: number;
    usersPerRole?: Record<string, number>;
    schools?: { code: string; name: string }[];
  };
}

@Injectable({ providedIn: 'root' })
export class HttpRoleDashboardApi extends RoleDashboardApi {
  private readonly http = inject(HttpClient);
  private readonly roles = inject(RoleApi);
  private readonly auditApi = inject(AuditApi);

  /** Real figures of the accounts of the administrator's schools, and the open academic year. Setup steps, rules and recent changes have no backend yet. */
  admin(): Observable<AdminDashboard> {
    return forkJoin({
      d: this.http.get<BackendDashboard>(`${API_BASE_URL}/dashboard`),
      roles: this.roles.list(),
      // The open academic year (204 without body when none is open).
      year: this.http.get<{ libelle: string } | null>(`${API_BASE_URL}/academic-years/current`).pipe(catchError(() => of(null)))
    }).pipe(
      map(({ d, roles, year }) => {
        const s = d.stats ?? {};
        return {
          usersByRole: roles.filter((r) => r.active).map((r) => ({ role: r.code, label: r.label, count: s.usersPerRole?.[r.code] ?? 0 })),
          usersTotal: s.totalUsers ?? 0,
          neverSignedIn: s.neverSignedIn ?? 0,
          deactivated: s.inactiveUsers ?? 0,
          schools: s.schools ?? [],
          academicYear: year?.libelle ?? null,
          activeRules: null,
          setup: [],
          recent: []
        };
      })
    );
  }

  /** Real figures of the school-scoped audit log (PB-06). */
  audit(): Observable<AuditDashboard> {
    return this.auditApi.summary().pipe(
      map((s) => ({
        perDay: s.perDay.length > 0 ? s.perDay : Array(30).fill(0),
        total: s.total,
        byAction: s.byAction.map((a) => ({ action: `audit.act.${a.action}`, count: a.count })),
        decisionsChanged: s.sensitiveCount,
        markCorrections: s.securityViolations,
        parameterChanges: s.last7Days,
        closedDeliberations: s.activeActors,
        sensitive: s.recentSensitive.map((e) => {
          const snap = e.after ?? e.before;
          const hint =
            (typeof snap?.['operation'] === 'string' && snap['operation']) ||
            (typeof snap?.['libelle'] === 'string' && snap['libelle']) ||
            (typeof snap?.['code'] === 'string' && snap['code']) ||
            (typeof snap?.['email'] === 'string' && snap['email']) ||
            (typeof snap?.['login'] === 'string' && snap['login']) ||
            '';
          const entityPrefix = e.entity;
          const object = hint
            ? `${entityPrefix} · ${hint}`
            : e.entity === 'Utilisateur' && e.actor
              ? e.actor
              : e.entityId != null
                ? `${entityPrefix} #${e.entityId}`
                : entityPrefix;
          return {
            at: e.date,
            actor: e.actor ?? e.actorLogin ?? 'System',
            action: `audit.act.${e.action}`,
            object,
            reason: e.reason ?? undefined,
            sensitive: e.sensitive
          };
        })
      }))
    );
  }
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

/** Audit log entries (MOCK), newest first; also listed on the Audit log page. */
export const AUDIT_EVENTS: AuditEvent[] = [
  { at: hoursAgo(0.6), actor: 'Pauline Nkoulou', action: 'audit.action.decision', object: 'Abega Mballa A. · N1', reason: 'Resit of Linear Algebra 2 passed' },
  { at: hoursAgo(2), actor: 'Pauline Nkoulou', action: 'audit.action.decisionChanged', object: 'Kamga Fotsing L. · N1', reason: 'Jury vote: AJOURNE to SOUS CONDITION', sensitive: true },
  { at: hoursAgo(5), actor: 'Rodrigue Tchinda', action: 'audit.action.markCorrection', object: 'Thermodynamics · SN · Essomba N.', reason: 'Typing error, 8.5 instead of 5.8', sensitive: true },
  { at: hoursAgo(26), actor: 'Pauline Nkoulou', action: 'audit.action.parameters', object: 'Deliberation N1 2025/2026', reason: 'Compensation floor 7 to 8 before the session', sensitive: true },
  { at: hoursAgo(30), actor: 'Daniel Essomba', action: 'audit.action.rule', object: 'Rule N1 to N2, version 3', reason: 'Credits 45 of 60 and English B2' },
  { at: hoursAgo(50), actor: 'Rodrigue Tchinda', action: 'audit.action.import', object: 'Marks N1 S2 (1 214 rows)' },
  { at: hoursAgo(76), actor: 'Daniel Essomba', action: 'audit.action.user', object: 'Carine Mballa · Jury Member' }
];

@Injectable({ providedIn: 'root' })
export class MockRoleDashboardApi extends RoleDashboardApi {
  /** Sample figures for tests and previews only: the app itself uses HttpRoleDashboardApi (real figures). */
  admin(): Observable<AdminDashboard> {
    const usersByRole = [
      { role: 'ADMIN', label: 'Administrateur', count: 1 },
      { role: 'GESTIONNAIRE', label: 'Gestionnaire académique', count: 3 },
      { role: 'JURY', label: 'Membre du jury', count: 8 },
      { role: 'PRESIDENT', label: 'Président du jury', count: 2 },
      { role: 'AUDITEUR', label: 'Auditeur', count: 1 }
    ];
    return this.sample({ usersByRole, usersTotal: 15, neverSignedIn: 2, deactivated: 1 });
  }

  private sample(users: Pick<AdminDashboard, 'usersByRole' | 'usersTotal' | 'neverSignedIn' | 'deactivated'>): Observable<AdminDashboard> {
    return of({
      ...users,
      schools: [
        { code: 'SCH1', name: 'School One' },
        { code: 'SCH2', name: 'School Two' }
      ],
      academicYear: '2025/2026',
      activeRules: 6,
      setup: [
        { key: 'admin.setup.year', done: true, detail: '2025/2026' },
        { key: 'admin.setup.programmes', done: true, detail: '7' },
        { key: 'admin.setup.units', done: true, detail: '142' },
        { key: 'admin.setup.rules', done: true, detail: '6' },
        { key: 'admin.setup.templates', done: false, detail: 'SCH2' }
      ],
      recent: AUDIT_EVENTS.filter((e) => ['audit.action.rule', 'audit.action.user', 'audit.action.import'].includes(e.action))
    }).pipe(delay(250));
  }

  audit(): Observable<AuditDashboard> {
    const perDay = [4, 6, 3, 8, 12, 9, 5, 2, 3, 7, 11, 14, 10, 6, 4, 9, 13, 18, 22, 17, 12, 8, 6, 11, 16, 24, 31, 27, 19, 14];
    const byAction = [
      { action: 'audit.action.decision', count: 142 },
      { action: 'audit.action.import', count: 61 },
      { action: 'audit.action.markCorrection', count: 23 },
      { action: 'audit.action.decisionChanged', count: 14 },
      { action: 'audit.action.parameters', count: 6 },
      { action: 'audit.action.rule', count: 5 },
      { action: 'audit.action.user', count: 9 }
    ];
    return of({
      perDay,
      total: perDay.reduce((a, b) => a + b, 0),
      byAction,
      decisionsChanged: 14,
      markCorrections: 23,
      parameterChanges: 6,
      closedDeliberations: 2,
      sensitive: AUDIT_EVENTS.filter((e) => e.sensitive || e.action === 'audit.action.rule')
    }).pipe(delay(250));
  }
}
