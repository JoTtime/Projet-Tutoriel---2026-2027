import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { API_BASE_URL, USE_MOCK_API } from '../config/api.config';
import { MOCK_USERS } from '../mocks/mock-user-admin.api';
import { AdminDashboard, AuditDashboard, AuditEvent } from '../models/role-dashboard.model';
import { ROLES } from '../models/role.model';

/** Dashboards of the Administrator and of the Auditor (the Academic Officer uses DashboardApi). */
@Injectable({
  providedIn: 'root',
  useFactory: () => (USE_MOCK_API ? inject(MockRoleDashboardApi) : inject(HttpRoleDashboardApi))
})
export abstract class RoleDashboardApi {
  abstract admin(): Observable<AdminDashboard>;
  abstract audit(): Observable<AuditDashboard>;
}

@Injectable({ providedIn: 'root' })
export class HttpRoleDashboardApi extends RoleDashboardApi {
  private readonly http = inject(HttpClient);

  admin(): Observable<AdminDashboard> {
    return this.http.get<AdminDashboard>(`${API_BASE_URL}/dashboards/admin`);
  }

  audit(): Observable<AuditDashboard> {
    return this.http.get<AuditDashboard>(`${API_BASE_URL}/dashboards/audit`);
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
  admin(): Observable<AdminDashboard> {
    const usersByRole = ROLES.map((role) => ({ role, count: MOCK_USERS.filter((u) => u.roles.includes(role)).length }));
    return of({
      usersByRole,
      usersTotal: MOCK_USERS.length,
      neverSignedIn: MOCK_USERS.filter((u) => u.active && u.lastSignInAt === null).length,
      deactivated: MOCK_USERS.filter((u) => !u.active).length,
      schools: [
        { code: 'SJI', name: 'Saint Jean Ingénieur' },
        { code: 'SJM', name: 'Saint Jean School of Management' }
      ],
      academicYear: '2025/2026',
      activeRules: 6,
      setup: [
        { key: 'admin.setup.year', done: true, detail: '2025/2026' },
        { key: 'admin.setup.programmes', done: true, detail: '7' },
        { key: 'admin.setup.units', done: true, detail: '142' },
        { key: 'admin.setup.rules', done: true, detail: '6' },
        { key: 'admin.setup.templates', done: false, detail: 'SJM' }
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
