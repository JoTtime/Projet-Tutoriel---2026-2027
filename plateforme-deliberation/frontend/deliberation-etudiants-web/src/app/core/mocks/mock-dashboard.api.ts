import { Injectable, inject } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { DeliberationDashboard, SessionSummary } from '../models/dashboard.model';
import { SchoolContextService } from '../services/school-context.service';
import { SelectedYearService } from '../services/selected-year.service';

/**
 * MOCK of the dashboard analytics endpoint until calculation/proposition endpoints are available.
 * The counts are kept coherent: 214 students = 148 ADMIS + 23 À DÉLIBÉRER + 31 AJOURNÉ + 12 BLOQUÉ POUR DETTE,
 * and the histogram (202 students, debt-blocked files excluded) has 23 students in the 42–44 margin.
 */
export const MOCK_DASHBOARD: DeliberationDashboard = {
  session: {
    id: 101,
    tag: 'L1',
    programme: 'Sample Programme',
    level: 'Level 1',
    cycle: 'First Cycle',
    schoolName: 'School',
    academicYear: '2025 / 2026',
    chairName: 'Jury Chair'
  },
  ruleVersion: 'v1',
  steps: [
    { label: 'dash.step.import', status: 'done', detail: '0 errors' },
    { label: 'dash.step.checks', status: 'done' },
    { label: 'dash.step.rules', status: 'done', detail: 'Rule N1 → N2, v1' },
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
    { studentId: 'STD2501-046', fullName: 'Nguemo Tchakounte Brice Arnaud', annualCredits: 44, resitUnit: 'Linear Algebra 2', resitDetail: '3 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'STD2501-018', fullName: 'Abega Mballa Aurélie Pascaline', annualCredits: 43, resitUnit: 'Technical English 1', resitDetail: '2 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'STD2501-077', fullName: 'Kamga Fotsing Landry Junior', annualCredits: 42, resitUnit: 'Thermodynamics', resitDetail: '3 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'STD2501-120', fullName: 'Essomo Ndjock Prisca', annualCredits: 44, resitUnit: 'Electronics 1', resitDetail: '4 credits · Closes the gap', resitClosesGap: true },
    { studentId: 'STD2501-089', fullName: 'Mvondo Ayissi Sandrine', annualCredits: 42, resitUnit: 'Multiple course units', resitDetail: 'No single UE closes the gap', resitClosesGap: false }
  ],
  otherDeliberations: [
    { id: 102, title: 'Level 2', rule: 'Cumulative credits ≥ 120', stepsDone: 2 },
    { id: 104, title: 'Level 4', rule: 'No debt in Level 3', stepsDone: 0 }
  ]
};

/**
 * MOCK of GET /api/v1/deliberations/current/dashboard. Uses the active school and selected academic year
 * from SchoolContextService and SelectedYearService so no school name is ever hardcoded.
 */
@Injectable({ providedIn: 'root' })
export class MockDashboardApi {
  private readonly schoolContext = inject(SchoolContextService);
  private readonly yearContext = inject(SelectedYearService);

  getCurrent(): Observable<DeliberationDashboard> {
    const data = structuredClone(MOCK_DASHBOARD);
    const school = this.schoolContext.currentSchool();
    const year = this.yearContext.selected();
    if (school) {
      data.session.schoolName = school.label;
    }
    if (year) {
      data.session.academicYear = year.label;
    }
    return of(data).pipe(delay(120));
  }

  getCurrentSession(): Observable<SessionSummary> {
    const school = this.schoolContext.currentSchool();
    const year = this.yearContext.selected();
    return of({
      ...MOCK_DASHBOARD.session,
      schoolName: school?.label ?? MOCK_DASHBOARD.session.schoolName,
      academicYear: year?.label ?? MOCK_DASHBOARD.session.academicYear
    });
  }
}
