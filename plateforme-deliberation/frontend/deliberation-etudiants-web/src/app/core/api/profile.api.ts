import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import type { PasswordChangeResult } from './auth.api';

/** My own profile (the backend knows the account from the token). */
export interface MyProfile {
  firstName: string;
  lastName: string;
  email: string;
  schools: string[];
}

/** Exact answer of GET / PUT /api/v1/me (backend UserResponse). */
interface BackendMe {
  login: string;
  nom: string;
  prenom: string;
  email: string | null;
  ecoles: string[];
}

@Injectable({ providedIn: 'root', useFactory: () => inject(HttpProfileApi) })
export abstract class ProfileApi {
  abstract me(): Observable<MyProfile>;
  /** Updates my first and last name. E-mail, roles and schools stay with the Administrator. */
  abstract update(profile: Pick<MyProfile, 'firstName' | 'lastName'>): Observable<MyProfile>;
  /** Changing the password revokes the old tokens: the answer carries the new one, which must replace it. */
  abstract changePassword(currentPassword: string, newPassword: string): Observable<PasswordChangeResult>;
}

@Injectable({ providedIn: 'root' })
export class HttpProfileApi extends ProfileApi {
  private readonly http = inject(HttpClient);

  me(): Observable<MyProfile> {
    return this.http.get<BackendMe>(`${API_BASE_URL}/me`).pipe(map(toProfile));
  }

  update(p: Pick<MyProfile, 'firstName' | 'lastName'>): Observable<MyProfile> {
    return this.http.put<BackendMe>(`${API_BASE_URL}/me`, { prenom: p.firstName, nom: p.lastName }).pipe(map(toProfile));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<PasswordChangeResult> {
    return this.http.put<PasswordChangeResult>(`${API_BASE_URL}/me/password`, { currentPassword, newPassword });
  }
}

function toProfile(u: BackendMe): MyProfile {
  return { firstName: u.prenom, lastName: u.nom, email: u.email ?? u.login, schools: u.ecoles };
}
