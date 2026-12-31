import { HttpClient } from '@angular/common/http';
import { Injectable, WritableSignal, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  AcademicYear,
  AcademicYearDraft,
  Semester,
  SemesterDraft,
  YearContent,
  YearHistoryEntry,
  YearStatus,
  YearTransition
} from '../models/academic-year.model';

/**
 * Academic years (PB-10, F01, UC-04), against the backend `/api/v1/academic-years`. Always the real backend.
 * Every signed-in user reads them; only the Administrator changes them. Every change is written to the audit
 * log with its reason. `currentYear` is shared with the header, so opening or closing a year shows there at once.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpAcademicYearApi) })
export abstract class AcademicYearApi {
  /** The open year: undefined while unknown, null when no year is open. */
  abstract readonly currentYear: WritableSignal<AcademicYear | null | undefined>;
  /** Reads the open year again (after a status change, at sign-in). */
  abstract refreshCurrent(): void;
  /** All years, the most recent first. */
  abstract list(): Observable<AcademicYear[]>;
  abstract create(draft: AcademicYearDraft): Observable<AcademicYear>;
  abstract update(id: number, draft: AcademicYearDraft): Observable<AcademicYear>;
  abstract changeStatus(id: number, status: YearTransition, reason: string): Observable<AcademicYear>;
  /** Deletes a planned year that holds nothing (created by mistake). The server refuses any other year. */
  abstract remove(id: number): Observable<void>;
  /** What the year holds: enrolments, classes, courses, marks, deliberations. */
  abstract content(id: number): Observable<YearContent>;
  /** Changes of the year and of its semesters, the newest first (Administrator and Auditor). */
  abstract history(id: number): Observable<YearHistoryEntry[]>;
}

/** Exact shapes of the backend answers (records AcademicYearResponse, SemesterResponse). */
interface BackendSemester {
  id: number;
  rang: number;
  libelle: string;
  dateDebut: string | null;
  dateFin: string | null;
}

interface BackendContent {
  inscriptions: number;
  classes: number;
  enseignements: number;
  notes: number;
  deliberations: Record<string, number>;
  redoublants?: number;
  parEcole?: Record<string, number>;
  parNiveau?: Record<string, number>;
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

interface BackendYear {
  id: number;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  statut: YearStatus;
  semestres: BackendSemester[];
}

@Injectable({ providedIn: 'root' })
export class HttpAcademicYearApi extends AcademicYearApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/academic-years`;

  readonly currentYear = signal<AcademicYear | null | undefined>(undefined);

  refreshCurrent(): void {
    // 204 No Content (no open year) arrives as a null body.
    this.http.get<BackendYear | null>(`${this.url}/current`).subscribe({
      next: (y) => this.currentYear.set(y ? toYear(y) : null),
      error: () => this.currentYear.set(undefined)
    });
  }

  list(): Observable<AcademicYear[]> {
    return this.http.get<BackendYear[]>(this.url).pipe(map((years) => years.map(toYear)));
  }

  create(draft: AcademicYearDraft): Observable<AcademicYear> {
    return this.http
      .post<BackendYear>(this.url, { libelle: draft.label, dateDebut: draft.start, dateFin: draft.end, motif: draft.reason || null })
      .pipe(map(toYear));
  }

  update(id: number, draft: AcademicYearDraft): Observable<AcademicYear> {
    return this.http
      .put<BackendYear>(`${this.url}/${id}`, {
        libelle: draft.label,
        dateDebut: draft.start,
        dateFin: draft.end,
        semestres: (draft.semesters ?? []).map(toBackendSemester),
        motif: draft.reason || null
      })
      .pipe(
        map(toYear),
        tap((y) => this.syncCurrent(y))
      );
  }

  changeStatus(id: number, status: YearTransition, reason: string): Observable<AcademicYear> {
    return this.http.patch<BackendYear>(`${this.url}/${id}/status`, { statut: status, motif: reason || null }).pipe(
      map(toYear),
      tap(() => this.refreshCurrent())
    );
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  content(id: number): Observable<YearContent> {
    return this.http.get<BackendContent>(`${this.url}/${id}/content`).pipe(
      map((c) => ({
        enrolments: c.inscriptions,
        classes: c.classes,
        courses: c.enseignements,
        marks: c.notes,
        deliberations: c.deliberations ?? {},
        repeaters: c.redoublants ?? 0,
        bySchool: c.parEcole ?? {},
        byLevel: c.parNiveau ?? {}
      }))
    );
  }

  history(id: number): Observable<YearHistoryEntry[]> {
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

  /** The edited year is the open one: the header follows its new label. */
  private syncCurrent(y: AcademicYear): void {
    if (y.status === 'OUVERTE') {
      this.currentYear.set(y);
    }
  }
}

function toYear(y: BackendYear): AcademicYear {
  return {
    id: y.id,
    label: y.libelle,
    start: y.dateDebut,
    end: y.dateFin,
    status: y.statut,
    semesters: y.semestres.map(toSemester)
  };
}

function toSemester(s: BackendSemester): Semester {
  return { id: s.id, rank: s.rang === 2 ? 2 : 1, label: s.libelle, start: s.dateDebut, end: s.dateFin };
}

function toBackendSemester(s: SemesterDraft): { rang: number; libelle: string; dateDebut: string | null; dateFin: string | null } {
  return { rang: s.rank, libelle: s.label, dateDebut: s.start, dateFin: s.end };
}
