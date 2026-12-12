import type { PasswordChangeResult } from '../api/auth.api';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, delay, mergeMap, of, throwError, timer } from 'rxjs';

/** Stand-in for PUT /api/v1/me/password, used by the tests only. Nothing in the app reads it any more. */
@Injectable({ providedIn: 'root' })
export class MockProfileApi {
  /** Accepts any current password; the new one needs at least 10 characters. */
  changePassword(current: string, next: string): Observable<PasswordChangeResult> {
    if (!current || next.length < 10) {
      return timer(400).pipe(mergeMap(() => throwError(() => new HttpErrorResponse({ status: 400 }))));
    }
    return of({ accessToken: 'mock-token', expiresInSeconds: 43200 }).pipe(delay(400));
  }
}
