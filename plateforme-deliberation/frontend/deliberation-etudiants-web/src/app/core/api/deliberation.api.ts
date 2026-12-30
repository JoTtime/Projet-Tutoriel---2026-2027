import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  CohortOption,
  DeliberationHistoryEntry,
  DeliberationSession,
  DeliberationStatus,
  EligibleJuryUser,
  JuryMember,
  JuryRole,
  OpenDeliberationDraft,
  RuleSummary,
  UpdateJuryDraft
} from '../models/deliberation.model';

/**
 * Deliberation sessions and jury appointment (PB-28, UC-13), backed by `/api/v1/deliberations`.
 * Always uses the real backend.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpDeliberationApi) })
export abstract class DeliberationApi {
  abstract list(academicYearId?: number | null): Observable<DeliberationSession[]>;
  abstract get(id: number): Observable<DeliberationSession>;
  abstract history(id: number): Observable<DeliberationHistoryEntry[]>;
  abstract cohorts(academicYearId: number): Observable<CohortOption[]>;
  abstract eligibleJury(classId?: number | null): Observable<EligibleJuryUser[]>;
  abstract openSession(draft: OpenDeliberationDraft): Observable<DeliberationSession>;
  abstract updateJury(id: number, draft: UpdateJuryDraft): Observable<DeliberationSession>;
}

interface BackendRule {
  id: number;
  code: string;
  version: number;
  libelle: string;
}

interface BackendJuryMember {
  utilisateurId: number;
  nom: string;
  prenom: string;
  email: string | null;
  roleJury: JuryRole;
  designeLe: string;
}

interface BackendDeliberation {
  id: number;
  anneeAcademiqueId: number;
  anneeLibelle: string;
  ecoleCode: string;
  cycleId: number;
  cycleCode: string;
  cycleLibelle: string;
  filiereId: number;
  filiereLibelle: string;
  specialiteLibelle: string | null;
  classeId: number | null;
  classeLibelle: string | null;
  niveau: number;
  statut: DeliberationStatus;
  regle: BackendRule | null;
  president: BackendJuryMember | null;
  membres: BackendJuryMember[];
  creePar: string | null;
  creeLe: string;
}

interface BackendCohortOption {
  classeId: number;
  classeLibelle: string;
  ecoleCode: string;
  cycleId: number;
  cycleCode: string;
  cycleLibelle: string;
  filiereId: number | null;
  filiereLibelle: string | null;
  specialiteLibelle: string | null;
  niveau: number;
  sessionId: number | null;
  sessionStatut: DeliberationStatus | null;
  regleActive: BackendRule | null;
}

interface BackendEligibleUser {
  id: number;
  nom: string;
  prenom: string;
  email: string | null;
  roles: string[];
  canChair: boolean;
}

interface BackendAuditEntry {
  id: number;
  date: string;
  entite: string;
  entiteId: number | null;
  action: string;
  auteur: string | null;
  motif: string | null;
  changements: { champ: string; avant: string | null; apres: string | null }[];
}

@Injectable({ providedIn: 'root' })
export class HttpDeliberationApi extends DeliberationApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/deliberations`;

  list(academicYearId?: number | null): Observable<DeliberationSession[]> {
    let params = new HttpParams();
    if (academicYearId != null) {
      params = params.set('anneeAcademiqueId', String(academicYearId));
    }
    return this.http.get<BackendDeliberation[]>(this.url, { params }).pipe(map((rows) => rows.map(toSession)));
  }

  get(id: number): Observable<DeliberationSession> {
    return this.http.get<BackendDeliberation>(`${this.url}/${id}`).pipe(map(toSession));
  }

  history(id: number): Observable<DeliberationHistoryEntry[]> {
    return this.http.get<BackendAuditEntry[]>(`${this.url}/${id}/history`).pipe(
      map((lines) =>
        lines.map((l) => ({
          id: l.id,
          at: l.date,
          object: l.entite,
          objectId: l.entiteId,
          action: l.action,
          author: l.auteur,
          reason: l.motif,
          changes: (l.changements ?? []).map((c) => ({ field: c.champ, before: c.avant, after: c.apres }))
        }))
      )
    );
  }

  cohorts(academicYearId: number): Observable<CohortOption[]> {
    const params = new HttpParams().set('anneeAcademiqueId', String(academicYearId));
    return this.http.get<BackendCohortOption[]>(`${this.url}/cohorts`, { params }).pipe(map((rows) => rows.map(toCohort)));
  }

  eligibleJury(classId?: number | null): Observable<EligibleJuryUser[]> {
    let params = new HttpParams();
    if (classId != null) {
      params = params.set('classeId', String(classId));
    }
    return this.http.get<BackendEligibleUser[]>(`${this.url}/eligible-jury`, { params }).pipe(
      map((users) =>
        users.map((u) => ({
          id: u.id,
          lastName: u.nom,
          firstName: u.prenom,
          email: u.email,
          roles: u.roles ?? [],
          canChair: u.canChair
        }))
      )
    );
  }

  openSession(draft: OpenDeliberationDraft): Observable<DeliberationSession> {
    return this.http
      .post<BackendDeliberation>(this.url, {
        anneeAcademiqueId: draft.academicYearId,
        classeId: draft.classId,
        presidentId: draft.chairId,
        membreIds: draft.memberIds,
        motif: draft.reason?.trim() || null
      })
      .pipe(map(toSession));
  }

  updateJury(id: number, draft: UpdateJuryDraft): Observable<DeliberationSession> {
    return this.http
      .put<BackendDeliberation>(`${this.url}/${id}/jury`, {
        presidentId: draft.chairId,
        membreIds: draft.memberIds,
        motif: draft.reason?.trim() || null
      })
      .pipe(map(toSession));
  }
}

function toRule(r: BackendRule | null): RuleSummary | null {
  return r ? { id: r.id, code: r.code, version: r.version, label: r.libelle } : null;
}

function toMember(m: BackendJuryMember): JuryMember {
  return {
    userId: m.utilisateurId,
    lastName: m.nom,
    firstName: m.prenom,
    email: m.email,
    role: m.roleJury,
    appointedAt: m.designeLe
  };
}

function toSession(d: BackendDeliberation): DeliberationSession {
  return {
    id: d.id,
    academicYearId: d.anneeAcademiqueId,
    academicYearLabel: d.anneeLibelle,
    schoolCode: d.ecoleCode,
    cycleId: d.cycleId,
    cycleCode: d.cycleCode,
    cycleLabel: d.cycleLibelle,
    programmeId: d.filiereId,
    programmeLabel: d.filiereLibelle,
    specialisationLabel: d.specialiteLibelle,
    classId: d.classeId,
    classLabel: d.classeLibelle,
    level: d.niveau,
    status: d.statut,
    rule: toRule(d.regle),
    chair: d.president ? toMember(d.president) : null,
    members: (d.membres ?? []).map(toMember),
    createdBy: d.creePar,
    createdAt: d.creeLe
  };
}

function toCohort(c: BackendCohortOption): CohortOption {
  return {
    classId: c.classeId,
    classLabel: c.classeLibelle,
    schoolCode: c.ecoleCode,
    cycleId: c.cycleId,
    cycleCode: c.cycleCode,
    cycleLabel: c.cycleLibelle,
    programmeId: c.filiereId,
    programmeLabel: c.filiereLibelle,
    specialisationLabel: c.specialiteLibelle,
    level: c.niveau,
    sessionId: c.sessionId,
    sessionStatus: c.sessionStatut,
    activeRule: toRule(c.regleActive)
  };
}
