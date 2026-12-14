import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { WebOnlyAccountError } from '../models/auth-errors';
import { Role } from '../models/role.model';
import { deviceId } from '../services/device-id';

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
  /** Lifetime of the access token, in seconds (the app session never outlives it). */
  expiresInSeconds?: number;
  /** Time without activity after which the app signs the person out (PB-07), in seconds. */
  idleTimeoutSeconds?: number;
}

/** Why the app ends the session: the person pressed "Sign out", or nothing happened for too long. */
export type LogoutReason = 'USER' | 'INACTIVITY';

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
  idleTimeoutSeconds?: number;
}

@Injectable({
  providedIn: 'root',
  useFactory: () => inject(HttpAuthApi)
})
export abstract class AuthApi {
  abstract login(request: LoginRequest): Observable<LoginResponse>;
  /** Signs in with a Google ID token; the account must exist already (same endpoint as the web app). */
  abstract loginWithGoogle(idToken: string): Observable<LoginResponse>;
  /** Sends a reset link by e-mail. The answer is the same whether the address exists or not. */
  abstract requestPasswordReset(email: string): Observable<void>;
  /** Replaces the temporary password at the first sign-in; the answer carries the new token. */
  abstract changePassword(accessToken: string, currentPassword: string, newPassword: string): Observable<PasswordChangeResult>;
  /** Ends the session on the server (POST /auth/logout): the token stops working at once. */
  abstract logout(accessToken: string, reason: LogoutReason): Observable<void>;
  /** Tells the server the person is still working (GET /auth/session), so the session stays open. */
  abstract touchSession(): Observable<void>;
}

@Injectable({ providedIn: 'root' })
export class HttpAuthApi extends AuthApi {
  private readonly http = inject(HttpClient);

  /**
   * The backend field is called "login" and accepts the e-mail address or the account login.
   * The "client" field tells the server this is the mobile application: it refuses (403 WRONG_CLIENT)
   * accounts whose roles only work on the web platform (A1, NFR-11).
   */
  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http
      .post<BackendLoginResponse>(`${API_BASE_URL}/auth/login`, {
        login: request.email.trim(),
        password: request.password,
        client: 'MOBILE',
        deviceId: deviceId()
      })
      .pipe(
        map(toLoginResponse),
        catchError((err: unknown) => throwError(() => (isWrongClient(err) ? new WebOnlyAccountError() : err)))
      );
  }

  /** Not offered by the backend (no Google button on the sign-in page). */
  loginWithGoogle(idToken: string): Observable<LoginResponse> {
    return this.http.post<BackendLoginResponse>(`${API_BASE_URL}/auth/google`, { idToken }).pipe(map(toLoginResponse));
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/password-reset-requests`, { email });
  }

  changePassword(accessToken: string, currentPassword: string, newPassword: string): Observable<PasswordChangeResult> {
    return this.http.put<PasswordChangeResult>(
      `${API_BASE_URL}/me/password`,
      { currentPassword, newPassword },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
  }

  /** The token is passed explicitly: the app forgets it right after sending this request. */
  logout(accessToken: string, reason: LogoutReason): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/logout`, { reason }, { headers: { Authorization: `Bearer ${accessToken}` } });
  }

  touchSession(): Observable<void> {
    return this.http.get(`${API_BASE_URL}/auth/session`).pipe(map(() => undefined));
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
    expiresInSeconds: r.expiresInSeconds,
    idleTimeoutSeconds: r.idleTimeoutSeconds
  };
}
