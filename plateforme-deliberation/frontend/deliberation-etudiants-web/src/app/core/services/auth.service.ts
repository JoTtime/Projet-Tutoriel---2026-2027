import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { AuthApi, LoginRequest, LoginResponse, LogoutReason } from '../api/auth.api';
import { DEV_BYPASS_AUTH } from '../config/dev.config';
import { ACCESS } from '../config/access.config';
import { Permission } from '../models/permission.model';
import { TokenStorageService } from './token-storage.service';

export type { LoginRequest, LoginResponse } from '../api/auth.api';

export { MobileOnlyAccountError } from '../models/auth-errors';

/** The dashboard a person gets, from what he or she may do. */
export type HomeKind = 'administration' | 'academic' | 'audit' | 'basic';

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
    return this.api.loginWithGoogle(idToken).pipe(tap((r) => this.save(r)));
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
    return DEV_BYPASS_AUTH || this.hasStoredSession();
  }

  /** True when the person holds at least one of these permissions. */
  can(permissions: Permission[]): boolean {
    if (DEV_BYPASS_AUTH) {
      return true;
    }
    const held = this.storage.getPermissions() ?? [];
    return permissions.some((permission) => held.includes(permission));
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
    return !DEV_BYPASS_AUTH && this.storage.getToken() !== null && this.storage.getPermissions() !== null;
  }

  getEmail(): string {
    return this.storage.getEmail() ?? '';
  }

  getFullName(): string {
    return this.storage.getFullName() ?? (DEV_BYPASS_AUTH ? 'Development mode' : '');
  }

  /** Name of the main role, as stored by the school (see the roleName pipe to show it). */
  getRoleLabel(): string {
    return this.storage.getRoleLabel();
  }

  /** The dashboard: accounts first, then the academic work, then the audit log. Any other role gets its list of pages. */
  getHome(): HomeKind {
    if (this.can(ACCESS.users)) {
      return 'administration';
    }
    if (this.can([...ACCESS.academic, ...ACCESS.resits, ...ACCESS.deliberation, ...ACCESS.pv])) {
      return 'academic';
    }
    return this.can(ACCESS.audit) ? 'audit' : 'basic';
  }

  getInitials(): string {
    return this.getFullName()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join('');
  }

  private save(r: LoginResponse): void {
    this.storage.save(
      {
        token: r.accessToken,
        email: r.email,
        fullName: r.fullName,
        roles: r.roles,
        roleLabel: r.roleLabel,
        permissions: r.permissions,
        idleSeconds: r.idleTimeoutSeconds
      },
      this.remember
    );
  }
}
