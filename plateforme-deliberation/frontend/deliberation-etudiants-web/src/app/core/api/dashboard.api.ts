import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { MockDashboardApi } from '../mocks/mock-dashboard.api';
import { DeliberationDashboard, SessionSummary } from '../models/dashboard.model';

/**
 * Dashboard of the current deliberation session.
 * No backend endpoint yet: the mock implementation is used. Expected endpoint:
 * GET /api/v1/deliberations/current/dashboard.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(MockDashboardApi) })
export abstract class DashboardApi {
  abstract getCurrent(): Observable<DeliberationDashboard>;
  /** Session shown in the header ("Current session"). */
  abstract getCurrentSession(): Observable<SessionSummary>;
}
