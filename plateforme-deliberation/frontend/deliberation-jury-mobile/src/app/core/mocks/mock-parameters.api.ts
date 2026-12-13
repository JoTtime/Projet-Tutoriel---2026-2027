import { Injectable, inject } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { ParameterVersion, SchoolSettings, SessionParameters, ValidationParameters } from '../models/parameters.model';
import { ThemeService } from '../services/theme.service';

/** Default validation parameters of Saint Jean Ingénieur (brief, decisions D2 and D12). */
export const SJI_DEFAULTS: ValidationParameters = {
  compensationEnabled: true,
  compensationFloor: 7,
  eliminationMark: 7,
  passMark: 10,
  minSemesterGpa: 2,
  resitMode: 'REPLACE'
};

const SJI_SCHOOL: SchoolSettings = {
  schoolName: 'Saint Jean Ingénieur',
  debtsForRepeaters: false,
  maxThresholdMargin: 3,
  minJuryMembers: 3,
  gpaScale: '18-00035'
};

/** Settings of Saint Jean School of Management (sample values until the backend serves the school settings). */
const SJM_SCHOOL: SchoolSettings = {
  ...SJI_SCHOOL,
  schoolName: 'Saint Jean School of Management'
};

const v1: ParameterVersion = {
  version: 1,
  parameters: SJI_DEFAULTS,
  changedBy: 'Daniel Essomba',
  changedAt: '2026-10-06T09:00:00Z',
  reason: 'params.reason.defaults'
};

/**
 * MOCK of the parameter endpoints. N1 already has a second version (compensation off).
 * The school settings shown follow the school of the signed-in account (an @saintjeanmanagement address is SJM).
 */
@Injectable({ providedIn: 'root' })
export class MockParametersApi {
  private readonly theme = inject(ThemeService);
  private readonly store = new Map<number, SessionParameters>([
    [
      101,
      {
        sessionId: 101,
        current: {
          version: 2,
          parameters: { ...SJI_DEFAULTS, compensationEnabled: false },
          changedBy: 'Pauline Nkoulou',
          changedAt: '2026-11-24T15:20:00Z',
          reason: 'Compensation (CPC) off for Level 1, as agreed before the jury session.'
        },
        history: [v1],
        school: SJI_SCHOOL
      }
    ]
  ]);

  get(sessionId: number): Observable<SessionParameters> {
    return of(this.read(sessionId)).pipe(delay(150));
  }

  /** Archives the current set and makes a new version (the server also recomputes the results). */
  update(sessionId: number, parameters: ValidationParameters, reason: string): Observable<SessionParameters> {
    const before = this.read(sessionId);
    const next: SessionParameters = {
      ...before,
      current: {
        version: before.current.version + 1,
        parameters: { ...parameters },
        changedBy: 'Pauline Nkoulou',
        changedAt: new Date().toISOString(),
        reason
      },
      history: [before.current, ...before.history]
    };
    this.store.set(sessionId, next);
    return of(structuredClone(next)).pipe(delay(700));
  }

  private read(sessionId: number): SessionParameters {
    const found = this.store.get(sessionId) ?? { sessionId, current: v1, history: [], school: SJI_SCHOOL };
    return structuredClone({ ...found, school: this.theme.schoolTag() === 'SJM' ? SJM_SCHOOL : SJI_SCHOOL });
  }
}
