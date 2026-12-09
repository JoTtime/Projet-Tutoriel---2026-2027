import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { MockProfileApi } from '../mocks/mock-profile.api';
import { ActivityEntry, JuryProfile, TrustedDevice } from '../models/profile.model';

/**
 * Profile of the signed-in user. No backend endpoint yet: the mock is used. Expected endpoints:
 * GET /api/v1/me, GET /api/v1/me/activity, GET /api/v1/me/devices, POST /api/v1/me/password.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(MockProfileApi) })
export abstract class ProfileApi {
  abstract me(email: string): Observable<JuryProfile>;
  abstract activity(chair: boolean): Observable<ActivityEntry[]>;
  abstract devices(): Observable<TrustedDevice[]>;
  abstract changePassword(current: string, next: string): Observable<void>;
}
