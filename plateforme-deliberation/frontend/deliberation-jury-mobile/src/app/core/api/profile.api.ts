import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import type { PasswordChangeResult } from './auth.api';
import { JuryProfile } from '../models/profile.model';
import { Role } from '../models/role.model';

/**
 * Profile of the signed-in user: identity (GET / PUT /api/v1/me) and password (PUT /api/v1/me/password), all on the
 * backend. "My activity" and "Trusted devices" were removed: they had no endpoint and showed invented data.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpProfileApi) })
export abstract class ProfileApi {
  abstract me(email: string): Observable<JuryProfile>;
  /** Changing the password revokes the old tokens: the answer carries the new one, which must replace it. */
  abstract changePassword(current: string, next: string): Observable<PasswordChangeResult>;
  /** Updates my own first and last name (PUT /api/v1/me). E-mail, role and school stay with the Administrator. */
  abstract update(firstName: string, lastName: string): Observable<JuryProfile>;
}

/** Exact answer of GET /api/v1/me (backend UserResponse). */
interface BackendMe {
  login: string;
  nom: string;
  prenom: string;
  email: string | null;
  roles: Role[];
  ecoles: string[];
}

const SCHOOL_NAMES: Record<string, string> = {
  SJI: 'Saint Jean Ingénieur',
  SJM: 'Saint Jean School of Management'
};

function toProfile(u: BackendMe): JuryProfile {
  return {
    email: u.email ?? u.login,
    firstName: u.prenom,
    lastName: u.nom,
    roles: u.roles,
    school: u.ecoles.map((code) => SCHOOL_NAMES[code] ?? code).join(' · ')
  };
}

@Injectable({ providedIn: 'root' })
export class HttpProfileApi extends ProfileApi {
  private readonly http = inject(HttpClient);

  /** The e-mail argument is not needed: the backend knows the account from the token. */
  me(_email: string): Observable<JuryProfile> {
    return this.http.get<BackendMe>(`${API_BASE_URL}/me`).pipe(map(toProfile));
  }

  update(firstName: string, lastName: string): Observable<JuryProfile> {
    return this.http.put<BackendMe>(`${API_BASE_URL}/me`, { prenom: firstName, nom: lastName }).pipe(map(toProfile));
  }

  changePassword(current: string, next: string): Observable<PasswordChangeResult> {
    return this.http.put<PasswordChangeResult>(`${API_BASE_URL}/me/password`, { currentPassword: current, newPassword: next });
  }
}
