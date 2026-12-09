import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, delay, mergeMap, of, throwError, timer } from 'rxjs';

import { ActivityEntry, JuryProfile, TrustedDevice } from '../models/profile.model';
import { MOCK_ACCOUNTS } from './mock-auth.api';

const HOUR = 3_600_000;

/** MOCK of the profile endpoints, with the content of the mock-up "Profile v8". */
@Injectable({ providedIn: 'root' })
export class MockProfileApi {
  me(email: string): Observable<JuryProfile> {
    const account = MOCK_ACCOUNTS.find((a) => a.email === email) ?? MOCK_ACCOUNTS[0]!;
    const [firstName = '', ...rest] = account.fullName.split(' ');
    return of({
      email: account.email,
      firstName,
      lastName: rest.join(' '),
      roles: account.roles,
      school: 'Saint Jean Ingénieur'
    }).pipe(delay(80));
  }

  /** Extract of the audit log. Decision codes stay in French. */
  activity(chair: boolean): Observable<ActivityEntry[]> {
    const chairEntries: ActivityEntry[] = [
      { id: 5, action: 'Authorised Abega Mballa Aurélie under condition', detail: 'A DELIBERER → SOUS CONDITION, today 09:12' },
      { id: 4, action: 'Validated 6 proposals in bulk', detail: 'Yesterday, 17:05' },
      { id: 3, action: 'Set the exceptional threshold to 42 credits', detail: 'Margin of 3 credits, yesterday 16:40' },
      { id: 2, action: 'Changed the validation parameters of Engineering, Level 1', detail: 'Compensation (CPC) off, version 2' },
      { id: 1, action: 'Validated and closed Engineering, Level 2', detail: 'Last week' }
    ];
    const memberEntries: ActivityEntry[] = [
      { id: 3, action: 'Recommended a decision for Kamga Fotsing Landry', detail: 'A DELIBERER → SOUS CONDITION, today 10:02' },
      { id: 2, action: 'Consulted the borderline cases of Engineering, Level 1', detail: 'Yesterday, 16:12' },
      { id: 1, action: 'Signed in on the Delibero app', detail: 'Yesterday, 16:05' }
    ];
    return of(chair ? chairEntries : memberEntries).pipe(delay(80));
  }

  devices(): Observable<TrustedDevice[]> {
    return of([
      { id: 1, name: 'Samsung Galaxy A34 · Android 14', lastSeen: new Date().toISOString(), current: true },
      { id: 2, name: 'Tecno Spark 10 · Android 13', lastSeen: new Date(Date.now() - 26 * HOUR).toISOString(), current: false }
    ]).pipe(delay(80));
  }

  /** Accepts any current password; the new one needs at least 10 characters. */
  changePassword(current: string, next: string): Observable<void> {
    if (!current || next.length < 10) {
      return timer(400).pipe(mergeMap(() => throwError(() => new HttpErrorResponse({ status: 400 }))));
    }
    return of(undefined).pipe(delay(400));
  }
}
