import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { Role } from '../models/role.model';
import { SchoolCode } from '../models/school.model';
import {
  CreatedAccount,
  ImportedAccount,
  PasswordReset,
  UserAccount,
  UserAccountDraft,
  UserImportPreview,
  UserImportResult,
  UserImportRow
} from '../models/user-account.model';

export type UserStatusFilter = '' | 'active' | 'deactivated' | 'never';

/** Filters and paging sent to the backend (GET /users). */
export interface UserQuery {
  q: string;
  role: Role | '';
  status: UserStatusFilter;
  school: SchoolCode | '';
  page: number;
  size: number;
}

export interface UserPage {
  users: UserAccount[];
  page: number;
  totalPages: number;
  totalElements: number;
}

/** Figures of the screen's cards, from GET /dashboard (scoped to the administrator's schools). */
export interface UserFigures {
  total: number;
  active: number;
  deactivated: number;
  neverSignedIn: number;
  byRole: Record<Role, number>;
}

/**
 * Account management by the Administrator (UC-03), against the backend `/api/v1/users`.
 * A created, imported or reset account gets a random temporary password that the backend e-mails to the user.
 * The Administrator never sees it (A3). When the e-mail could not be sent (`emailSent` false), correct the address
 * if needed and reset the password to send a new one. The person must change it at the first sign-in.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpUserAdminApi) })
export abstract class UserAdminApi {
  /** One page of accounts; the filters are applied by the backend. */
  abstract search(query: UserQuery): Observable<UserPage>;
  /** Totals and per-role counts for the cards. */
  abstract figures(): Observable<UserFigures>;
  abstract create(draft: UserAccountDraft): Observable<CreatedAccount>;
  abstract update(id: number, draft: UserAccountDraft): Observable<UserAccount>;
  abstract setActive(id: number, active: boolean): Observable<UserAccount>;
  /** Gives the account a new random temporary password, e-mailed to the user. */
  abstract resetPassword(id: number): Observable<PasswordReset>;
  abstract remove(id: number): Observable<void>;
  /** Dry run: checks every row of the file and saves nothing. */
  abstract previewImport(file: File): Observable<UserImportPreview>;
  /** Imports the valid rows of the previewed file. */
  abstract confirmImport(preview: UserImportPreview): Observable<UserImportResult>;
}

/** Exact shapes of the backend answers (records UserResponse, PageResponse, ImportReport...). */
interface BackendUser {
  id: number;
  login: string;
  nom: string;
  prenom: string;
  email: string | null;
  actif: boolean;
  roles: Role[];
  ecoles: SchoolCode[];
  derniereConnexion: string | null;
  doitChangerMdp: boolean;
}

interface BackendPage<T> {
  content: T[];
  page: number;
  totalPages: number;
  /** Assumed to exist in PageResponse; falls back to the page length when absent. */
  totalElements?: number;
}

interface BackendImported {
  row: number;
  login: string;
  nom: string;
  prenom: string;
  email: string | null;
  roles: string[];
  ecoles: string[];
  emailSent: boolean;
}

interface BackendImportReport {
  fileName: string;
  createdCount: number;
  rejectedCount: number;
  created: BackendImported[];
  errors: { row: number; login: string; messages: string[] }[];
}

/** Shape of GET /dashboard (DashboardResponse): the administrator's figures are inside `stats`. */
interface BackendDashboard {
  stats: {
    totalUsers?: number;
    activeUsers?: number;
    inactiveUsers?: number;
    neverSignedIn?: number;
    usersPerRole?: Record<string, number>;
  };
}

@Injectable({ providedIn: 'root' })
export class HttpUserAdminApi extends UserAdminApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/users`;

  search(q: UserQuery): Observable<UserPage> {
    let params = new HttpParams().set('page', q.page).set('size', q.size).set('sortBy', 'nom').set('direction', 'asc');
    if (q.q.trim()) {
      params = params.set('q', q.q.trim());
    }
    if (q.role) {
      params = params.set('role', q.role);
    }
    if (q.school) {
      params = params.set('ecole', q.school);
    }
    if (q.status === 'active') {
      params = params.set('actif', true);
    }
    if (q.status === 'deactivated') {
      params = params.set('actif', false);
    }
    if (q.status === 'never') {
      // Backend: `jamais=true` still has to be added (actif = true AND derniereConnexion IS NULL).
      params = params.set('actif', true).set('jamais', true);
    }
    return this.http.get<BackendPage<BackendUser>>(this.url, { params }).pipe(
      map((p) => ({
        users: p.content.map(toAccount),
        page: p.page,
        totalPages: p.totalPages,
        totalElements: p.totalElements ?? p.content.length
      }))
    );
  }

  figures(): Observable<UserFigures> {
    return this.http.get<BackendDashboard>(`${API_BASE_URL}/dashboard`).pipe(
      map(({ stats }) => ({
        total: stats.totalUsers ?? 0,
        active: stats.activeUsers ?? 0,
        deactivated: stats.inactiveUsers ?? 0,
        neverSignedIn: stats.neverSignedIn ?? 0,
        byRole: { ADMIN: 0, GESTIONNAIRE: 0, JURY: 0, PRESIDENT: 0, AUDITEUR: 0, ...stats.usersPerRole } as Record<Role, number>
      }))
    );
  }

  create(draft: UserAccountDraft): Observable<CreatedAccount> {
    return this.http
      .post<{ user: BackendUser; emailSent: boolean }>(this.url, body(draft))
      .pipe(map((r) => ({ user: toAccount(r.user), emailSent: !!r.emailSent })));
  }

  update(id: number, draft: UserAccountDraft): Observable<UserAccount> {
    return this.http.put<BackendUser>(`${this.url}/${id}`, body(draft)).pipe(map(toAccount));
  }

  setActive(id: number, active: boolean): Observable<UserAccount> {
    return this.http.patch<BackendUser>(`${this.url}/${id}/status`, { actif: active }).pipe(map(toAccount));
  }

  resetPassword(id: number): Observable<PasswordReset> {
    return this.http
      .post<{ emailSent: boolean }>(`${this.url}/${id}/reset-password`, {})
      .pipe(map((r) => ({ emailSent: !!r.emailSent })));
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  previewImport(file: File): Observable<UserImportPreview> {
    return this.http.post<BackendImportReport>(`${this.url}/import?dryRun=true`, formOf(file)).pipe(
      map((report) => {
        const ready: UserImportRow[] = report.created.map((c) => ({
          line: c.row,
          firstName: c.prenom,
          lastName: c.nom,
          email: c.email ?? c.login,
          roles: c.roles.join(', '),
          schools: c.ecoles.join(', '),
          error: null
        }));
        const rejected: UserImportRow[] = report.errors.map((e) => ({
          line: e.row,
          firstName: '',
          lastName: '',
          email: e.login,
          roles: '',
          schools: '',
          error: e.messages.join(' · ')
        }));
        return { file, fileName: report.fileName ?? file.name, rows: [...ready, ...rejected].sort((a, b) => a.line - b.line) };
      })
    );
  }

  confirmImport(preview: UserImportPreview): Observable<UserImportResult> {
    return this.http.post<BackendImportReport>(`${this.url}/import?dryRun=false`, formOf(preview.file)).pipe(
      map((report) => ({
        createdCount: report.createdCount,
        rejectedCount: report.rejectedCount,
        accounts: report.created.map(
          (c): ImportedAccount => ({
            line: c.row,
            name: `${c.prenom} ${c.nom}`.trim(),
            email: c.email ?? c.login,
            emailSent: !!c.emailSent
          })
        )
      }))
    );
  }
}

function toAccount(u: BackendUser): UserAccount {
  return {
    id: u.id,
    login: u.login,
    email: u.email ?? u.login,
    firstName: u.prenom,
    lastName: u.nom,
    roles: u.roles,
    schools: u.ecoles,
    active: u.actif,
    lastSignInAt: u.derniereConnexion,
    mustChangePassword: u.doitChangerMdp
  };
}

function body(draft: UserAccountDraft): { nom: string; prenom: string; email: string; roles: Role[]; ecoles: SchoolCode[] } {
  return { nom: draft.lastName, prenom: draft.firstName, email: draft.email, roles: draft.roles, ecoles: draft.schools };
}

function formOf(file: File): FormData {
  const form = new FormData();
  form.append('file', file, file.name);
  return form;
}
