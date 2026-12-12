import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { MobileOnlyAccountError } from '../models/auth-errors';
import { Role } from '../models/role.model';

/** People sign in with their e-mail address and password (decision D6 bis). */
export interface LoginRequest {
  email: string;
  password: string;
}

/** What the app keeps of a sign-in (built from the backend answer, see HttpAuthApi). */
export interface LoginResponse {
  accessToken: string;
  email: string;
  fullName: string;
  roles: Role[];
  /** True while the person still uses the temporary password received by e-mail. */
  mustChangePassword: boolean;
  /** Dashboard path chosen by the backend for the main role (informative: the app opens its own dashboard). */
  dashboardPath?: string;
  /** Lifetime of the access token, in seconds. */
  expiresInSeconds?: number;
}

/** New token returned by PUT /me/password: changing the password revokes the tokens issued before. */
export interface PasswordChangeResult {
  accessToken: string;
  expiresInSeconds: number;
}

/** Exact answer of POST /api/v1/auth/login (backend LoginResponse record). */
interface BackendLoginResponse {
  accessToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: { id: number; login: string; nom: string; prenom: string; email: string | null; roles: Role[] };
  dashboardPath: string;
  menu: string[];
  mustChangePassword: boolean;
}

@Injectable({
  providedIn: 'root',
  useFactory: () => inject(HttpAuthApi)
})
export abstract class AuthApi {
  abstract login(request: LoginRequest): Observable<LoginResponse>;
  /**
   * Signs in with a Google ID token. The backend checks the token with Google and opens the session
   * of the account that has this e-mail address; there is no sign-up through Google.
   */
  abstract loginWithGoogle(idToken: string): Observable<LoginResponse>;
  /** Sends a reset link by e-mail. The answer is the same whether the address exists or not. */
  abstract requestPasswordReset(email: string): Observable<void>;
  /** Sets a new password with the single-use token of the reset link (POST /auth/password-reset-confirmations). */
  abstract confirmPasswordReset(token: string, newPassword: string): Observable<void>;
  /** Replaces the temporary password at the first sign-in; the answer carries the new token. */
  abstract changePassword(accessToken: string, currentPassword: string, newPassword: string): Observable<PasswordChangeResult>;
}

@Injectable({ providedIn: 'root' })
export class HttpAuthApi extends AuthApi {
  private readonly http = inject(HttpClient);

  /**
   * The backend field is called "login" and accepts the e-mail address or the account login.
   * The "client" field tells the server this is the web client: it refuses (403 WRONG_CLIENT) accounts
   * whose roles only work on the mobile application (A1, NFR-11).
   */
  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http
      .post<BackendLoginResponse>(`${API_BASE_URL}/auth/login`, {
        login: request.email.trim(),
        password: request.password,
        client: 'WEB'
      })
      .pipe(
        map(toLoginResponse),
        catchError((err: unknown) =>
          throwError(() => (isWrongClient(err) ? new MobileOnlyAccountError() : err))
        )
      );
  }

  /** Not offered by the backend (no Google button on the sign-in page). */
  loginWithGoogle(idToken: string): Observable<LoginResponse> {
    return this.http.post<BackendLoginResponse>(`${API_BASE_URL}/auth/google`, { idToken }).pipe(map(toLoginResponse));
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/password-reset-requests`, { email });
  }

  confirmPasswordReset(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/password-reset-confirmations`, { token, newPassword });
  }

  changePassword(accessToken: string, currentPassword: string, newPassword: string): Observable<PasswordChangeResult> {
    return this.http.put<PasswordChangeResult>(
      `${API_BASE_URL}/me/password`,
      { currentPassword, newPassword },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
  }
}

function isWrongClient(err: unknown): boolean {
  const e = err as { status?: number; error?: { details?: string[] } } | null;
  return e?.status === 403 && (e.error?.details ?? []).includes('WRONG_CLIENT');
}

function toLoginResponse(r: BackendLoginResponse): LoginResponse {
  return {
    accessToken: r.accessToken,
    email: r.user.email ?? r.user.login,
    fullName: `${r.user.prenom} ${r.user.nom}`.trim(),
    roles: r.user.roles,
    mustChangePassword: r.mustChangePassword,
    dashboardPath: r.dashboardPath,
    expiresInSeconds: r.expiresInSeconds
  };
}
