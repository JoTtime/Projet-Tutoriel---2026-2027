import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { MockJurySessionApi } from '../mocks/mock-jury-session.api';
import { JuryFile, RecentDecision } from '../models/jury-file.model';
import { JurySession } from '../models/session.model';

/**
 * Sessions the signed-in jury member sits on, and the files of a session. No backend endpoint yet: the mock is used.
 * Expected endpoints: GET /api/v1/jury/sessions, GET /api/v1/jury/sessions/{id}/files, GET /api/v1/jury/sessions/{id}/decisions.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(MockJurySessionApi) })
export abstract class JurySessionApi {
  abstract list(): Observable<JurySession[]>;
  abstract files(sessionId: number): Observable<JuryFile[]>;
  abstract recentDecisions(sessionId: number): Observable<RecentDecision[]>;
}
