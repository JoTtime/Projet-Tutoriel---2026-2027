import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { MySchools, SchoolColor, SchoolCopySummary, SchoolDraft, SchoolInfo } from '../models/school.model';

/**
 * Schools configuration and active-account school list (PB-64), backed by `/api/v1/schools` and `/api/v1/me/schools`.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpSchoolApi) })
export abstract class SchoolApi {
  abstract mySchools(): Observable<MySchools>;
  abstract list(): Observable<SchoolInfo[]>;
  abstract create(draft: SchoolDraft): Observable<SchoolInfo>;
  abstract update(id: number, draft: SchoolDraft): Observable<SchoolInfo>;
  abstract setActive(id: number, active: boolean): Observable<SchoolInfo>;
  abstract updateLogo(id: number, logo: string): Observable<SchoolInfo>;
  abstract deleteLogo(id: number): Observable<void>;
}

interface BackendMySchool {
  id: number;
  code: string;
  libelle: string;
  actif: boolean;
  couleur: SchoolColor;
  logo: string | null;
}

interface BackendMySchools {
  everySchool: boolean;
  schools: BackendMySchool[];
}

interface BackendCopySummary {
  cycles: number;
  niveaux: number;
  filieres: number;
  specialites: number;
  parametres: number;
  regles: number;
  roles: number;
}

interface BackendSchool {
  id: number;
  code: string;
  libelle: string;
  actif: boolean;
  couleur: SchoolColor;
  domaineEmail: string | null;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  logo: string | null;
  filieres: number;
  classes: number;
  utilisateursExclusifs: number;
  modifiable: boolean;
  copie?: BackendCopySummary | null;
}

@Injectable({ providedIn: 'root' })
export class HttpSchoolApi extends SchoolApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/schools`;

  mySchools(): Observable<MySchools> {
    return this.http.get<BackendMySchools>(`${API_BASE_URL}/me/schools`).pipe(
      map((res) => ({
        everySchool: !!res.everySchool,
        schools: (res.schools ?? []).map((s) => ({
          id: s.id,
          code: s.code,
          label: s.libelle,
          active: s.actif,
          color: s.couleur ?? 'BLUE',
          logo: s.logo ?? null
        }))
      }))
    );
  }

  list(): Observable<SchoolInfo[]> {
    return this.http.get<BackendSchool[]>(this.url).pipe(map((rows) => rows.map(toSchoolInfo)));
  }

  create(draft: SchoolDraft): Observable<SchoolInfo> {
    return this.http
      .post<BackendSchool>(this.url, {
        ...toBody(draft),
        copieDe: draft.copyFromId ?? null
      })
      .pipe(map(toSchoolInfo));
  }

  update(id: number, draft: SchoolDraft): Observable<SchoolInfo> {
    return this.http.put<BackendSchool>(`${this.url}/${id}`, toBody(draft)).pipe(map(toSchoolInfo));
  }

  setActive(id: number, active: boolean): Observable<SchoolInfo> {
    return this.http.patch<BackendSchool>(`${this.url}/${id}/status`, { actif: active }).pipe(map(toSchoolInfo));
  }

  updateLogo(id: number, logo: string): Observable<SchoolInfo> {
    return this.http.put<BackendSchool>(`${this.url}/${id}/logo`, { logo }).pipe(map(toSchoolInfo));
  }

  deleteLogo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}/logo`);
  }
}

function toBody(draft: SchoolDraft) {
  return {
    code: draft.code.trim(),
    libelle: draft.label.trim(),
    couleur: draft.color,
    domaineEmail: blankToNull(draft.emailDomain),
    email: blankToNull(draft.email),
    telephone: blankToNull(draft.phone),
    adresse: blankToNull(draft.address)
  };
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function toCopySummary(c?: BackendCopySummary | null): SchoolCopySummary | null {
  if (!c) {
    return null;
  }
  return {
    cycles: c.cycles,
    levels: c.niveaux,
    programmes: c.filieres,
    specialisations: c.specialites,
    parameters: c.parametres,
    rules: c.regles,
    roles: c.roles
  };
}

function toSchoolInfo(s: BackendSchool): SchoolInfo {
  return {
    id: s.id,
    code: s.code,
    label: s.libelle,
    active: s.actif,
    color: s.couleur ?? 'BLUE',
    emailDomain: s.domaineEmail ?? null,
    email: s.email ?? null,
    phone: s.telephone ?? null,
    address: s.adresse ?? null,
    logo: s.logo ?? null,
    programmes: s.filieres ?? 0,
    cohorts: s.classes ?? 0,
    exclusiveUsers: s.utilisateursExclusifs ?? 0,
    editable: !!s.modifiable,
    copySummary: toCopySummary(s.copie)
  };
}
