import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { AuthApi, LoginRequest, LoginResponse, LogoutReason } from '../api/auth.api';
import { DEV_BYPASS_AUTH } from '../config/dev.config';
import { MobileOnlyAccountError } from '../models/auth-errors';
import { ROLE_KEYS, Role, WEB_ROLES } from '../models/role.model';
import { TokenStorageService } from './token-storage.service';

export type { LoginRequest, LoginResponse } from '../api/auth.api';

export { MobileOnlyAccountError } from '../models/auth-errors';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly storage = inject(TokenStorageService);
  private remember = false;
  /** Changes when the person edits their profile, so that headers showing the name refresh. */
  readonly identityVersion = signal(0);

  /**
   * Checks the e-mail and password. The session is saved at once, unless the temporary password
   * must be changed first (see completeFirstSignIn).
   */
  login(request: LoginRequest, remember = false): Observable<LoginResponse> {
    this.remember = remember;
    return this.api.login(request).pipe(
      map((r) => this.webOnly(r)),
      tap((r) => {
        if (!r.mustChangePassword) {
          this.save(r);
        }
      })
    );
  }

  /** Google sign-in: the account must exist already (created or imported by the Administrator). */
  loginWithGoogle(idToken: string, remember = false): Observable<LoginResponse> {
    this.remember = remember;
    return this.api.loginWithGoogle(idToken).pipe(
      map((r) => this.webOnly(r)),
      tap((r) => this.save(r))
    );
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.api.requestPasswordReset(email.trim().toLowerCase());
  }

  /** Choose a new password with the token of the e-mailed link. The person signs in afterwards (no session is opened). */
  confirmPasswordReset(token: string, newPassword: string): Observable<void> {
    return this.api.confirmPasswordReset(token, newPassword);
  }

  /**
   * Replaces the temporary password, then opens the session with the NEW token: the server revokes
   * the one received at sign-in as soon as the password changes.
   */
  completeFirstSignIn(response: LoginResponse, temporaryPassword: string, newPassword: string): Observable<void> {
    return this.api.changePassword(response.accessToken, temporaryPassword, newPassword).pipe(
      tap((changed) => this.save({ ...response, accessToken: changed.accessToken, expiresInSeconds: changed.expiresInSeconds })),
      map(() => undefined)
    );
  }

  /** After a password change from the settings: keep the new token, the old one no longer works. */
  replaceToken(token: string): void {
    this.storage.updateToken(token);
  }

  /**
   * Signs out: the server ends the session (the token stops working at once, PB-07), then the app forgets it.
   * The app does not wait for the answer: without a network the session still ends here, and on the server
   * after the inactivity delay.
   */
  logout(reason: LogoutReason = 'USER'): void {
    const token = this.storage.getToken();
    if (token && !DEV_BYPASS_AUTH) {
      this.api.logout(token, reason).subscribe({ error: () => undefined });
    }
    this.clearSession();
  }

  /**
   * Forgets the session without telling the server, which already ended it (401).
   * The school colour stays until the sign-in page opens (it resets it there): the dashboard being left keeps its colour.
   */
  clearSession(): void {
    this.storage.clear();
  }

  isAuthenticated(): boolean {
    return DEV_BYPASS_AUTH || this.storage.getToken() !== null;
  }

  hasAnyRole(roles: Role[]): boolean {
    if (DEV_BYPASS_AUTH) {
      return true;
    }
    const current = this.storage.getRoles();
    return roles.some((role) => current.includes(role));
  }

  updateIdentity(email: string, fullName: string): void {
    if (email === this.getEmail() && fullName === this.getFullName()) {
      return;
    }
    this.storage.updateIdentity(email, fullName);
    this.identityVersion.update((v) => v + 1);
  }

  /** True when a real session token is stored (not the development bypass). */
  hasStoredSession(): boolean {
    return !DEV_BYPASS_AUTH && this.storage.getToken() !== null;
  }

  getEmail(): string {
    return this.storage.getEmail() ?? '';
  }

  getFullName(): string {
    return this.storage.getFullName() ?? (DEV_BYPASS_AUTH ? 'Development mode' : '');
  }

  /** Translation key of the main web role. */
  getRoleKey(): string {
    const roles = DEV_BYPASS_AUTH ? WEB_ROLES : this.storage.getRoles();
    const main = WEB_ROLES.find((r) => roles.includes(r));
    return main ? ROLE_KEYS[main] : '';
  }

  /** Main web role, which picks the dashboard: Administrator, then Academic Officer, then Auditor. */
  getMainRole(): Role {
    const roles = DEV_BYPASS_AUTH ? WEB_ROLES : this.storage.getRoles();
    return WEB_ROLES.find((r) => roles.includes(r)) ?? 'GESTIONNAIRE';
  }

  getInitials(): string {
    return this.getFullName()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join('');
  }

  private webOnly(r: LoginResponse): LoginResponse {
    if (!r.roles.some((role) => WEB_ROLES.includes(role))) {
      throw new MobileOnlyAccountError();
    }
    return r;
  }

  private save(r: LoginResponse): void {
    this.storage.save(r.accessToken, r.email, r.roles, r.fullName, this.remember, r.idleTimeoutSeconds);
  }
}
