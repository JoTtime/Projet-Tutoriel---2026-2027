import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';

import { UserAccount, UserAccountDraft, UserImportPreview } from '../models/user-account.model';

const HOUR = 3_600_000;
const at = (hoursAgo: number): string => new Date(Date.now() - hoursAgo * HOUR).toISOString();

/** Accounts of the sample dataset. Also used by the mock sign-in. */
export const MOCK_USERS: UserAccount[] = [
  { id: 1, login: 'r.tchinda@university.edu', email: 'r.tchinda@university.edu', firstName: 'Rodrigue', lastName: 'Tchinda', roles: ['GESTIONNAIRE'], schools: ['SCH1'], active: true, lastSignInAt: at(1.5), mustChangePassword: false },
  { id: 2, login: 'p.nkoulou@university.edu', email: 'p.nkoulou@university.edu', firstName: 'Pauline', lastName: 'Nkoulou', roles: ['PRESIDENT'], schools: ['SCH1'], active: true, lastSignInAt: at(26), mustChangePassword: false },
  { id: 3, login: 's.fotso@university.edu', email: 's.fotso@university.edu', firstName: 'Samuel', lastName: 'Fotso', roles: ['JURY'], schools: ['SCH1'], active: true, lastSignInAt: at(50), mustChangePassword: false },
  { id: 4, login: 'c.mballa@university.edu', email: 'c.mballa@university.edu', firstName: 'Carine', lastName: 'Mballa', roles: ['JURY'], schools: ['SCH1', 'SCH2'], active: true, lastSignInAt: null, mustChangePassword: false },
  { id: 5, login: 'm.owona@university.edu', email: 'm.owona@university.edu', firstName: 'Marc', lastName: 'Owona', roles: ['GESTIONNAIRE', 'JURY'], schools: ['SCH2'], active: true, lastSignInAt: null, mustChangePassword: false },
  { id: 6, login: 'h.ngono@university.edu', email: 'h.ngono@university.edu', firstName: 'Hervé', lastName: 'Ngono', roles: ['AUDITEUR'], schools: ['SCH1', 'SCH2'], active: true, lastSignInAt: at(24 * 6), mustChangePassword: false },
  { id: 7, login: 'a.bello@university.edu', email: 'a.bello@university.edu', firstName: 'Aïcha', lastName: 'Bello', roles: ['GESTIONNAIRE'], schools: ['SCH2'], active: false, lastSignInAt: at(24 * 34), mustChangePassword: false },
  { id: 8, login: 'd.essomba@university.edu', email: 'd.essomba@university.edu', firstName: 'Daniel', lastName: 'Essomba', roles: ['ADMIN'], schools: ['SCH1', 'SCH2'], active: true, lastSignInAt: at(0.8), mustChangePassword: false }
];

/**
 * MOCK of the user endpoints (UC-03). New accounts get a temporary password by e-mail (sent by the backend),
 * to change at the first sign-in.
 */
@Injectable({ providedIn: 'root' })
export class MockUserAdminApi {
  private nextId = 9;
  private users: UserAccount[] = MOCK_USERS.map((u) => ({ ...u }));

  list(): Observable<UserAccount[]> {
    return of(this.users.map((u) => ({ ...u }))).pipe(delay(120));
  }

  create(draft: UserAccountDraft): Observable<UserAccount> {
    if (this.emailTaken(draft.email)) {
      return this.conflict();
    }
    const user: UserAccount = { id: this.nextId++, login: draft.email, ...draft, active: true, lastSignInAt: null, mustChangePassword: true };
    this.users = [user, ...this.users];
    return of({ ...user }).pipe(delay(250));
  }

  update(id: number, draft: UserAccountDraft): Observable<UserAccount> {
    if (this.emailTaken(draft.email, id)) {
      return this.conflict();
    }
    this.users = this.users.map((u) => (u.id === id ? { ...u, ...draft } : u));
    return of({ ...this.users.find((u) => u.id === id)! }).pipe(delay(250));
  }

  setActive(id: number, active: boolean): Observable<UserAccount> {
    this.users = this.users.map((u) => (u.id === id ? { ...u, active } : u));
    return of({ ...this.users.find((u) => u.id === id)! }).pipe(delay(150));
  }

  /** The backend reads the Excel file and checks each row. The mock returns a fixed sample. */
  previewImport(file: File): Observable<UserImportPreview> {
    const rows = [
      { line: 2, firstName: 'Joseph', lastName: 'Abena', email: 'j.abena@university.edu', roles: 'JURY', schools: 'SCH1' },
      { line: 3, firstName: 'Esther', lastName: 'Mvondo', email: 'e.mvondo@university.edu', roles: 'GESTIONNAIRE', schools: 'SCH2' },
      { line: 4, firstName: 'Brice', lastName: 'Nanga', email: 'b.nanga@university.edu', roles: 'JURY, PRESIDENT', schools: 'SCH1' },
      { line: 5, firstName: 'Lucie', lastName: 'Manga', email: 's.fotso@university.edu', roles: 'JURY', schools: 'SCH1' },
      { line: 6, firstName: 'Alain', lastName: 'Ndongo', email: 'a.ndongo@university.edu', roles: 'DOYEN', schools: 'SCH2' },
      { line: 7, firstName: 'Grace', lastName: 'Tamba', email: 'grace.tamba', roles: 'AUDITEUR', schools: 'SCH1' }
    ].map((r) => ({ ...r, error: this.checkRow(r.email, r.roles) }));
    return of({ file, fileName: file.name, rows }).pipe(delay(600));
  }

  /** Creates the accounts of the ready rows. Returns how many were created. */
  confirmImport(preview: UserImportPreview): Observable<number> {
    const ready = preview.rows.filter((r) => r.error === null);
    for (const r of ready) {
      this.users = [
        {
          id: this.nextId++,
          login: r.email,
          email: r.email,
          firstName: r.firstName,
          lastName: r.lastName,
          roles: r.roles.split(/[,;]\s*/) as UserAccount['roles'],
          schools: r.schools.split(/[,;]\s*/) as UserAccount['schools'],
          active: true,
          lastSignInAt: null,
          mustChangePassword: true
        },
        ...this.users
      ];
    }
    return of(ready.length).pipe(delay(400));
  }

  private checkRow(email: string, roles: string): string | null {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return 'users.import.err.email';
    }
    if (this.emailTaken(email)) {
      return 'users.import.err.duplicate';
    }
    const known = ['ADMIN', 'GESTIONNAIRE', 'JURY', 'PRESIDENT', 'AUDITEUR'];
    return roles.split(/[,;]\s*/).every((r) => known.includes(r)) ? null : 'users.import.err.role';
  }

  private emailTaken(email: string, exceptId?: number): boolean {
    const wanted = email.trim().toLowerCase();
    return this.users.some((u) => u.email === wanted && u.id !== exceptId);
  }

  private conflict(): Observable<never> {
    return throwError(() => new HttpErrorResponse({ status: 409, statusText: 'Conflict' }));
  }
}
