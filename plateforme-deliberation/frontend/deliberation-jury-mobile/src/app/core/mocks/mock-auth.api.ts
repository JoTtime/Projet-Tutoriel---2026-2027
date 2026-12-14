import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, delay, mergeMap, of, throwError, timer } from 'rxjs';

import type { LoginRequest, LoginResponse, LogoutReason, PasswordChangeResult } from '../api/auth.api';
import { Role } from '../models/role.model';

/**
 * Demo accounts of the mock identity service (same people as the web mock). Any non-empty password is accepted.
 * c.mballa never signed in: she still has her temporary password and must change it.
 */
export const MOCK_ACCOUNTS: { email: string; fullName: string; roles: Role[]; temporary?: boolean }[] = [
  { email: 'p.nkoulou@saintjean.cm', fullName: 'Pauline Nkoulou', roles: ['PRESIDENT'] },
  { email: 's.fotso@saintjean.cm', fullName: 'Samuel Fotso', roles: ['JURY'] },
  { email: 'c.mballa@saintjean.cm', fullName: 'Carine Mballa', roles: ['JURY'], temporary: true },
  { email: 'm.owona@saintjean.cm', fullName: 'Marc Owona', roles: ['GESTIONNAIRE', 'JURY'], temporary: true },
  { email: 'd.essomba@saintjean.cm', fullName: 'Daniel Essomba', roles: ['ADMIN'] },
  { email: 'r.tchinda@saintjean.cm', fullName: 'Rodrigue Tchinda', roles: ['GESTIONNAIRE'] },
  { email: 'h.ngono@saintjean.cm', fullName: 'Hervé Ngono', roles: ['AUDITEUR'] }
];

/** MOCK of the identity endpoints, used while the backend identity module has no controller. */
@Injectable({ providedIn: 'root' })
export class MockAuthApi {
  private readonly changed = new Set<string>();

  login(request: LoginRequest): Observable<LoginResponse> {
    const email = request.email.trim().toLowerCase();
    const account = this.findAccount(email);
    if (!account || request.password.length === 0) {
      return timer(700).pipe(mergeMap(() => throwError(() => new HttpErrorResponse({ status: 401 }))));
    }
    return of({
      accessToken: `mock-token-${account.email}`,
      email: account.email,
      fullName: account.fullName,
      roles: account.roles,
      mustChangePassword: !!account.temporary && !this.changed.has(account.email)
    }).pipe(delay(700));
  }

  /** The mock token is "mock:<e-mail>", produced by the account picker of the sign-in screen. */
  loginWithGoogle(idToken: string): Observable<LoginResponse> {
    const email = idToken.replace(/^mock:/, '').toLowerCase();
    const account = this.findAccount(email);
    if (!account) {
      return timer(700).pipe(mergeMap(() => throwError(() => new HttpErrorResponse({ status: 401 }))));
    }
    return of({
      accessToken: `mock-token-${account.email}`,
      email: account.email,
      fullName: account.fullName,
      roles: account.roles,
      mustChangePassword: false
    }).pipe(delay(700));
  }

  requestPasswordReset(_email: string): Observable<void> {
    return of(undefined).pipe(delay(600));
  }

  changePassword(accessToken: string, _currentPassword: string, _newPassword: string): Observable<PasswordChangeResult> {
    this.changed.add(accessToken.replace('mock-token-', ''));
    return of({ accessToken, expiresInSeconds: 43200 }).pipe(delay(500));
  }

  logout(_accessToken: string, _reason: LogoutReason): Observable<void> {
    return of(undefined);
  }

  touchSession(): Observable<void> {
    return of(undefined);
  }

  private findAccount(email: string) {
    const exact = MOCK_ACCOUNTS.find((a) => a.email === email);
    if (exact) {
      return exact;
    }
    if (email.includes('@saintjeaningenieur') || email.includes('@saintjeanmanagement')) {
      const local = email.split('@')[0];
      const base = MOCK_ACCOUNTS.find((a) => a.email.split('@')[0] === local) ?? MOCK_ACCOUNTS[0];
      return { ...base, email, temporary: false };
    }
    return undefined;
  }
}
