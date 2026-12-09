import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { MockParametersApi } from '../mocks/mock-parameters.api';
import { SessionParameters, ValidationParameters } from '../models/parameters.model';

/**
 * Validation parameters of a deliberation (UC-28, decision D11). No backend endpoint yet: the mock is used.
 * Expected endpoints: GET /api/v1/deliberations/{id}/parameters and PUT /api/v1/deliberations/{id}/parameters
 * (body: parameters + reason). The server checks the status again, archives the previous set and recomputes.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(MockParametersApi) })
export abstract class ParametersApi {
  abstract get(sessionId: number): Observable<SessionParameters>;
  abstract update(sessionId: number, parameters: ValidationParameters, reason: string): Observable<SessionParameters>;
}
