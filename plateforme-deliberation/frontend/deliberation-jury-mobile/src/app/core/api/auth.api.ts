import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE_URL, USE_MOCK_API } from '../config/api.config';
import { MockAuthApi } from '../mocks/mock-auth.api';
import { Role } from '../models/role.model';

/** People sign in with their e-mail address and password (decision D6 bis). */
export interface LoginRequest {
  email: string;
  password: string;
}

/** Same contract as the web app (POST /api/v1/auth/login, to agree with the backend). */
export interface LoginResponse {
  accessToken: string;
  email: string;
  fullName: string;
  roles: Role[];
  /** True while the person still uses the temporary password received by e-mail. */
  mustChangePassword: boolean;
}

@Injectable({
  providedIn: 'root',
  useFactory: () => (USE_MOCK_API ? inject(MockAuthApi) : inject(HttpAuthApi))
})
export abstract class AuthApi {
  abstract login(request: LoginRequest): Observable<LoginResponse>;
  /** Signs in with a Google ID token; the account must exist already (same endpoint as the web app). */
  abstract loginWithGoogle(idToken: string): Observable<LoginResponse>;
  /** Sends a reset link by e-mail. The answer is the same whether the address exists or not. */
  abstract requestPasswordReset(email: string): Observable<void>;
  /** Replaces the temporary password at the first sign-in. */
  abstract changePassword(accessToken: string, currentPassword: string, newPassword: string): Observable<void>;
}

@Injectable({ providedIn: 'root' })
export class HttpAuthApi extends AuthApi {
  private readonly http = inject(HttpClient);

  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${API_BASE_URL}/auth/login`, request);
  }

  loginWithGoogle(idToken: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${API_BASE_URL}/auth/google`, { idToken });
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/password-reset-requests`, { email });
  }

  changePassword(accessToken: string, currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(
      `${API_BASE_URL}/auth/password`,
      { currentPassword, newPassword },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
  }
}
