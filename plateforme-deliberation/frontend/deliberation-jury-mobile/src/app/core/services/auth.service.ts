import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { AuthApi, LoginRequest, LoginResponse, LogoutReason } from '../api/auth.api';
import { WebOnlyAccountError } from '../models/auth-errors';
import { MOBILE_ROLES, ROLE_KEYS, Role } from '../models/role.model';
import { ThemeService } from './theme.service';
import { TokenStorageService } from './token-storage.service';

export type { LoginRequest, LoginResponse } from '../api/auth.api';

export { WebOnlyAccountError } from '../models/auth-errors';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly storage = inject(TokenStorageService);
  private readonly theme = inject(ThemeService);

  /**
   * Checks the e-mail and password. Only the Jury Member and the Jury Chair may use the app.
   * The session is saved at once, unless the temporary password must be changed first.
   */
  login(request: LoginRequest): Observable<LoginResponse> {
    return this.api.login(request).pipe(
      map((r) => {
        if (!this.hasMobileAccess(r.roles)) {
          throw new WebOnlyAccountError();
        }
        return r;
      }),
      tap((r) => {
        if (!r.mustChangePassword) {
          this.save(r);
        }
      })
    );
  }

  /** Google sign-in: only an existing jury account can open the app. */
  loginWithGoogle(idToken: string): Observable<LoginResponse> {
    return this.api.loginWithGoogle(idToken).pipe(
      map((r) => {
        if (!this.hasMobileAccess(r.roles)) {
          throw new WebOnlyAccountError();
        }
        return r;
      }),
      tap((r) => this.save(r))
    );
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.api.requestPasswordReset(email.trim().toLowerCase());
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

  /** After a password change from the profile: keep the new token, the old one no longer works. */
  replaceToken(token: string, expiresInSeconds?: number): void {
    this.storage.renewToken(token, expiresInSeconds ? expiresInSeconds * 1000 : undefined);
  }

  /**
   * Signs out: the server ends the session (the token stops working at once, PB-07), then the app forgets it.
   * The app does not wait for the answer: without a network the session still ends here, and on the server
   * after the inactivity delay.
   */
  logout(reason: LogoutReason = 'USER'): void {
    const token = this.storage.getToken();
    if (token && !this.isExpired()) {
      this.api.logout(token, reason).subscribe({ error: () => undefined });
    }
    this.clearSession();
  }

  /** Forgets the session without telling the server (it already ended there: 401, or the 12 hours are over). */
  clearSession(): void {
    this.storage.clear();
    this.theme.resetBrand();
  }

  /** True when a session exists and nothing happened in the app for longer than its delay (PB-07). */
  isIdle(now = Date.now()): boolean {
    if (this.storage.getToken() === null) {
      return false;
    }
    const last = this.storage.getLastActivity();
    if (last === null) {
      this.storage.markActivity(now);
      return false;
    }
    return now - last >= this.storage.getIdleMs();
  }

  isAuthenticated(now = Date.now()): boolean {
    return this.storage.getToken() !== null && !this.isExpired(now);
  }

  /** True when a session exists but its 12 hours are over. */
  isExpired(now = Date.now()): boolean {
    const expiresAt = this.storage.getExpiresAt();
    return this.storage.getToken() !== null && (expiresAt === null || now >= expiresAt);
  }

  hasMobileAccess(roles: Role[] = this.storage.getRoles()): boolean {
    return roles.some((role) => MOBILE_ROLES.includes(role));
  }

  /** The Jury Chair has the chair-only actions: threshold, parameters, final validation, closing. */
  isChair(): boolean {
    return this.storage.getRoles().includes('PRESIDENT');
  }

  /** Raised when the name or the e-mail changes, so that what shows them is drawn again (home, drawer). */
  readonly identityVersion = signal(0);

  updateIdentity(email: string, fullName: string): void {
    if (email === this.getEmail() && fullName === this.getFullName()) {
      return;
    }
    this.storage.updateIdentity(email, fullName);
    this.identityVersion.update((v) => v + 1);
  }

  getEmail(): string {
    return this.storage.getEmail() ?? '';
  }

  getFullName(): string {
    return this.storage.getFullName() ?? '';
  }

  /** Translation key of the jury role. */
  getRoleKey(): string {
    const roles = this.storage.getRoles();
    const main = (['PRESIDENT', 'JURY'] as Role[]).find((r) => roles.includes(r));
    return main ? ROLE_KEYS[main] : '';
  }

  private save(r: LoginResponse): void {
    const lifetimeMs = r.expiresInSeconds ? r.expiresInSeconds * 1000 : undefined;
    this.storage.save(r.accessToken, r.email, r.roles, r.fullName, Date.now(), lifetimeMs, r.idleTimeoutSeconds);
    this.identityVersion.update((v) => v + 1);
  }
}
