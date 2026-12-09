import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { AuthApi, LoginRequest, LoginResponse } from '../api/auth.api';
import { DEV_BYPASS_AUTH } from '../config/dev.config';
import { ROLE_KEYS, Role, WEB_ROLES } from '../models/role.model';
import { TokenStorageService } from './token-storage.service';

export type { LoginRequest, LoginResponse } from '../api/auth.api';

/** Thrown when the account only has jury roles: those people use the Delibero mobile app (D10). */
export class MobileOnlyAccountError extends Error {
  constructor() {
    super('MOBILE_ONLY');
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly storage = inject(TokenStorageService);
  private remember = false;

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

  /** Replaces the temporary password, then opens the session. */
  completeFirstSignIn(response: LoginResponse, temporaryPassword: string, newPassword: string): Observable<void> {
    return this.api
      .changePassword(response.accessToken, temporaryPassword, newPassword)
      .pipe(tap(() => this.save(response)));
  }

  logout(): void {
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
    this.storage.save(r.accessToken, r.email, r.roles, r.fullName, this.remember);
  }
}
