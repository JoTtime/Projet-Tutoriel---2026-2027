import { Injectable, inject } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { DeliberationDashboard, SessionSummary } from '../models/dashboard.model';
import { ThemeService } from '../services/theme.service';

/**
 * MOCK of the dashboard endpoint, with the figures of the mock-up "delibero-dashboard-v2".
 * The counts are kept coherent: 214 students = 148 ADMIS + 23 À DÉLIBÉRER + 31 AJOURNÉ + 12 BLOQUÉ POUR DETTE,
 * and the histogram (202 students, debt-blocked files excluded) has 23 students in the 42–44 margin.
 */
export const MOCK_DASHBOARD: DeliberationDashboard = {
  session: {
    id: 101,
    tag: 'N1',
    programme: 'Engineering',
    level: 'Level 1',
    cycle: 'Cycle Ingénieur',
    schoolName: 'Saint Jean Ingénieur',
    academicYear: '2025 / 2026',
    chairName: 'Pr. Nkoulou'
  },
  ruleVersion: 'v3',
  steps: [
    { label: 'dash.step.import', status: 'done', detail: '0 errors' },
    { label: 'dash.step.checks', status: 'done' },
    { label: 'dash.step.rules', status: 'done', detail: 'Rule N1 → N2, v3' },
    { label: 'dash.step.jury', status: 'current', detail: '9 decisions made, 14 to go' },
    { label: 'dash.step.resits', status: 'todo' },
    { label: 'dash.step.closure', status: 'todo' }
  ],
  thresholds: { annualCredits: 60, admissionThreshold: 45, exceptionalThreshold: 42 },
  totalStudents: 214,
  recordsVerified: true,
  borderlineCount: 23,
  borderlineUndecided: 14,
  decisionsMade: 9,
  blockedForDebt: 12,
  creditAxisStart: 30,
  creditHistogram: [1, 0, 0, 1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 7, 8, 7, 9, 11, 13, 15, 16, 16, 16, 15, 12, 8, 5, 2, 1, 1, 1],
  proposedOutcomes: [
    { state: 'ADMIS', count: 148 },
    { state: 'A_DELIBERER', count: 23 },
    { state: 'AJOURNE', count: 31 },
    { state: 'BLOQUE_POUR_DETTE', count: 12 }
  ],
  borderlineFiles: [
    { studentId: 'SJI2501-046', fullName: 'Nguemo Tchakounte Brice Arnaud', annualCredits: 44, resitUnit: 'Linear Algebra 2', resitDetail: '3 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJI2501-018', fullName: 'Abega Mballa Aurélie Pascaline', annualCredits: 43, resitUnit: 'Technical English 1', resitDetail: '2 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJI2501-077', fullName: 'Kamga Fotsing Landry Junior', annualCredits: 42, resitUnit: 'Thermodynamics', resitDetail: '3 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJI2501-120', fullName: 'Essomo Ndjock Prisca', annualCredits: 44, resitUnit: 'Electronics 1', resitDetail: '4 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJI2501-089', fullName: 'Mvondo Ayissi Sandrine', annualCredits: 42, resitUnit: 'Multiple course units', resitDetail: 'No single UE closes the gap', resitClosesGap: false }
  ],
  otherDeliberations: [
    { id: 102, title: 'Engineering, Level 2', rule: 'Cumulative credits ≥ 120', stepsDone: 2 },
    { id: 104, title: 'Engineering, Level 4', rule: 'No debt in Level 3', stepsDone: 0 }
  ]
};

/** Same sample for a Saint Jean School of Management account (same coherent counts, SJM programme and students). */
export const MOCK_DASHBOARD_SJM: DeliberationDashboard = {
  ...MOCK_DASHBOARD,
  session: {
    id: 201,
    tag: 'L1',
    programme: 'Management',
    level: 'Level 1',
    cycle: 'Cycle Licence',
    schoolName: 'Saint Jean School of Management',
    academicYear: '2025 / 2026',
    chairName: 'Pr. Ewane'
  },
  steps: MOCK_DASHBOARD.steps.map((step) =>
    step.label === 'dash.step.rules' ? { ...step, detail: 'Rule L1 → L2, v3' } : { ...step }
  ),
  borderlineFiles: [
    { studentId: 'SJM2501-031', fullName: 'Ngo Bassong Marie-Claire', annualCredits: 44, resitUnit: 'Financial Accounting 1', resitDetail: '3 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJM2501-007', fullName: 'Fouda Ateba Christian', annualCredits: 43, resitUnit: 'Business English 1', resitDetail: '2 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJM2501-064', fullName: 'Tchoupo Kamdem Rosine', annualCredits: 42, resitUnit: 'Microeconomics', resitDetail: '3 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJM2501-112', fullName: 'Owona Mballa Patrick', annualCredits: 44, resitUnit: 'Business Statistics', resitDetail: '4 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'SJM2501-095', fullName: 'Ebode Nkolo Vanessa', annualCredits: 42, resitUnit: 'Multiple course units', resitDetail: 'No single UE closes the gap', resitClosesGap: false }
  ],
  otherDeliberations: [
    { id: 205, title: 'Master, Level 4', rule: 'Annual credits ≥ 45', stepsDone: 4 },
    { id: 206, title: 'Licence, Level 2', rule: 'Cumulative credits ≥ 90', stepsDone: 3 }
  ]
};

/**
 * MOCK of GET /api/v1/deliberations/current/dashboard. The sample follows the school of the signed-in account
 * (the same rule as the colours: an @saintjeanmanagement address is SJM), so each school sees its own deliberation.
 */
@Injectable({ providedIn: 'root' })
export class MockDashboardApi {
  private readonly theme = inject(ThemeService);

  getCurrent(): Observable<DeliberationDashboard> {
    return of(structuredClone(this.sample())).pipe(delay(120));
  }

  getCurrentSession(): Observable<SessionSummary> {
    return of({ ...this.sample().session });
  }

  private sample(): DeliberationDashboard {
    return this.theme.schoolTag() === 'SJM' ? MOCK_DASHBOARD_SJM : MOCK_DASHBOARD;
  }
}
