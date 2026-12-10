import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { AuthApi, LoginRequest, LoginResponse } from '../api/auth.api';
import { MOBILE_ROLES, ROLE_KEYS, Role } from '../models/role.model';
import { ThemeService } from './theme.service';
import { TokenStorageService } from './token-storage.service';

export type { LoginRequest, LoginResponse } from '../api/auth.api';

/** Thrown when the account has no jury role: those people use the web platform (D10). */
export class WebOnlyAccountError extends Error {
  constructor() {
    super('WEB_ONLY');
  }
}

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

  /** Replaces the temporary password, then opens the session. */
  completeFirstSignIn(response: LoginResponse, temporaryPassword: string, newPassword: string): Observable<void> {
    return this.api
      .changePassword(response.accessToken, temporaryPassword, newPassword)
      .pipe(tap(() => this.save(response)));
  }

  logout(): void {
    this.storage.clear();
    this.theme.resetBrand();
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
    this.storage.save(r.accessToken, r.email, r.roles, r.fullName);
  }
}
