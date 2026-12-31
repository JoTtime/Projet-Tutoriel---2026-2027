import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, delay, mergeMap, of, throwError, timer } from 'rxjs';

import type { LoginRequest, LoginResponse, LogoutReason, PasswordChangeResult } from '../api/auth.api';
import { MOCK_USERS } from './mock-user-admin.api';

/**
 * MOCK of the identity endpoints, used while the backend identity module has no controller.
 * Accounts are the ones of the "Users and roles" mock (any non-empty password is accepted).
 * An account that never signed in still has its temporary password and must change it.
 */
@Injectable({ providedIn: 'root' })
export class MockAuthApi {
  private readonly changed = new Set<string>();

  login(request: LoginRequest): Observable<LoginResponse> {
    const email = request.email.trim().toLowerCase();
    const user = this.findUser(email);
    if (!user || request.password.length === 0) {
      return this.fail(401);
    }
    if (!user.active) {
      return this.fail(403);
    }
    return of({
      accessToken: `mock-token-${user.id}`,
      email: user.email,
      fullName: `${user.firstName} ${user.lastName}`,
      roles: user.roles,
      permissions: [],
      mustChangePassword: user.lastSignInAt === null && !this.changed.has(user.email)
    }).pipe(delay(700));
  }

  /** The mock token is "mock:<e-mail>", produced by the account picker of the sign-in page. */
  loginWithGoogle(idToken: string): Observable<LoginResponse> {
    const email = idToken.replace(/^mock:/, '').toLowerCase();
    const user = this.findUser(email);
    if (!user) {
      return this.fail(401);
    }
    if (!user.active) {
      return this.fail(403);
    }
    return of({
      accessToken: `mock-token-${user.id}`,
      email: user.email,
      fullName: `${user.firstName} ${user.lastName}`,
      roles: user.roles,
      permissions: [],
      mustChangePassword: false
    }).pipe(delay(700));
  }

  requestPasswordReset(_email: string): Observable<void> {
    return of(undefined).pipe(delay(600));
  }

  /** Demo: the token "invalid" plays an expired link, any other token is accepted. */
  confirmPasswordReset(token: string, _newPassword: string): Observable<void> {
    return token === 'invalid' ? this.fail(400) : of(undefined).pipe(delay(600));
  }

  changePassword(accessToken: string, _currentPassword: string, _newPassword: string): Observable<PasswordChangeResult> {
    const user = MOCK_USERS.find((u) => `mock-token-${u.id}` === accessToken);
    if (user) {
      this.changed.add(user.email);
    }
    return of({ accessToken, expiresInSeconds: 28800 }).pipe(delay(500));
  }

  logout(_accessToken: string, _reason: LogoutReason): Observable<void> {
    return of(undefined);
  }

  touchSession(): Observable<void> {
    return of(undefined);
  }

  private findUser(email: string) {
    const exact = MOCK_USERS.find((u) => u.email === email);
    if (exact) {
      return exact;
    }
    if (email.includes('@saintjeaningenieur') || email.includes('@saintjeanmanagement')) {
      const local = email.split('@')[0];
      const base =
        MOCK_USERS.find((u) => u.email.split('@')[0] === local && u.active) ??
        MOCK_USERS.find((u) => u.active && u.roles.includes('ADMIN')) ??
        MOCK_USERS[0];
      return { ...base, email, lastSignInAt: '2026-01-01T00:00:00Z' };
    }
    return undefined;
  }

  private fail(status: number): Observable<never> {
    return timer(700).pipe(mergeMap(() => throwError(() => new HttpErrorResponse({ status }))));
  }
}
