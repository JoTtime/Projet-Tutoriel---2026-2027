import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ProfileApi } from '../../../core/api/profile.api';
import { RoleApi } from '../../../core/api/role.api';
import { UserAdminApi, UserFigures, UserPage, UserQuery } from '../../../core/api/user-admin.api';
import { Permission } from '../../../core/models/permission.model';
import { RoleInfo } from '../../../core/models/role-info.model';
import { Role } from '../../../core/models/role.model';
import { SchoolCode } from '../../../core/models/school.model';
import {
  CreatedAccount,
  PasswordReset,
  UserAccount,
  UserAccountDraft,
  UserImportPreview,
  UserImportResult
} from '../../../core/models/user-account.model';
import { AuthService } from '../../../core/services/auth.service';
import { UsersComponent } from './users.component';

const hoursAgo = (h: number): string => new Date(Date.now() - h * 3_600_000).toISOString();

let nextRoleId = 1;
const role = (code: string, label: string, permissions: Permission[], more: Partial<RoleInfo> = {}): RoleInfo => ({
  id: nextRoleId++, code, label, client: 'WEB', active: true, school: null, permissions, users: 0, editable: true, ...more
});
/** The roles in the database: the five default ones, one that SJI created and one that is deactivated. */
const ROLES: RoleInfo[] = [
  role('ADMIN', 'Administrateur', ['MANAGE_USERS', 'MANAGE_ROLES']),
  role('GESTIONNAIRE', 'Gestionnaire académique', ['IMPORT_MARKS', 'CORRECT_MARK', 'ENTER_RESIT']),
  role('JURY', 'Membre du jury', ['DECIDE'], { client: 'MOBILE' }),
  role('PRESIDENT', 'Président du jury', ['DECIDE', 'CLOSE'], { client: 'MOBILE' }),
  role('AUDITEUR', 'Auditeur', ['VIEW_AUDIT']),
  role('SECRETARY_SJI', 'Secretary', ['IMPORT_MARKS'], { school: 'SJI' }),
  role('OLD_ROLE', 'Old role', ['IMPORT_MARKS'], { active: false })
];

function account(id: number, first: string, last: string, roles: Role[], active = true, signedIn: string | null = hoursAgo(5)): UserAccount {
  const email = `${first[0]}.${last}@test.local`.toLowerCase();
  return { id, login: email, email, firstName: first, lastName: last, roles, schools: ['SJI'] as SchoolCode[], active, lastSignInAt: signedIn, mustChangePassword: false };
}

/** In-memory stand-in for the backend (filters, paging and figures), only used by this test. */
@Injectable()
class FakeUserAdminApi extends UserAdminApi {
  private nextId = 100;
  lastQuery: UserQuery | null = null;
  users: UserAccount[] = [
    account(1, 'Rita', 'Gest', ['GESTIONNAIRE']),
    account(2, 'Paul', 'Chair', ['PRESIDENT']),
    account(3, 'Sam', 'Jury', ['JURY']),
    account(4, 'Cara', 'Jury', ['JURY'], true, null),
    account(5, 'Marc', 'Both', ['GESTIONNAIRE', 'JURY'], true, null),
    account(6, 'Herve', 'Audit', ['AUDITEUR']),
    account(7, 'Aicha', 'Off', ['GESTIONNAIRE'], false),
    account(8, 'Dan', 'Admin', ['ADMIN'])
  ];

  search(q: UserQuery): Observable<UserPage> {
    this.lastQuery = q;
    const text = q.q.trim().toLowerCase();
    const matching = this.users.filter((u) => {
      if (q.role && !u.roles.includes(q.role)) return false;
      if (q.school && !u.schools.includes(q.school)) return false;
      if (q.status === 'active' && !u.active) return false;
      if (q.status === 'deactivated' && u.active) return false;
      if (q.status === 'never' && !(u.active && !u.lastSignInAt)) return false;
      return !text || `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(text);
    });
    const totalPages = Math.ceil(matching.length / q.size);
    const content = matching.slice(q.page * q.size, (q.page + 1) * q.size).map((u) => ({ ...u }));
    return of({ users: content, page: q.page, totalPages, totalElements: matching.length });
  }

  figures(): Observable<UserFigures> {
    const byRole = Object.fromEntries(ROLES.map((r) => [r.code, this.users.filter((u) => u.roles.includes(r.code)).length]));
    return of({
      total: this.users.length,
      active: this.users.filter((u) => u.active).length,
      deactivated: this.users.filter((u) => !u.active).length,
      neverSignedIn: this.users.filter((u) => u.active && !u.lastSignInAt).length,
      byRole
    });
  }

  create(draft: UserAccountDraft): Observable<CreatedAccount> {
    if (this.users.some((u) => u.email === draft.email)) {
      return throwError(() => new HttpErrorResponse({ status: 409 }));
    }
    const user: UserAccount = { id: this.nextId++, login: draft.email, active: true, lastSignInAt: null, mustChangePassword: true, ...draft };
    this.users = [user, ...this.users];
    return of({ user, emailSent: false });
  }

  update(id: number, draft: UserAccountDraft): Observable<UserAccount> {
    this.users = this.users.map((u) => (u.id === id ? { ...u, ...draft } : u));
    return of({ ...this.users.find((u) => u.id === id)! });
  }

  setActive(id: number, active: boolean): Observable<UserAccount> {
    this.users = this.users.map((u) => (u.id === id ? { ...u, active } : u));
    return of({ ...this.users.find((u) => u.id === id)! });
  }

  resetPassword(): Observable<PasswordReset> {
    return of({ emailSent: true });
  }

  remove(id: number): Observable<void> {
    this.users = this.users.filter((u) => u.id !== id);
    return of(undefined);
  }

  previewImport(file: File): Observable<UserImportPreview> {
    const row = (line: number, error: string | null) => ({
      line,
      firstName: 'F' + line,
      lastName: 'L' + line,
      email: `i${line}@test.local`,
      roles: 'JURY',
      schools: 'SJI',
      error
    });
    return of({ file, fileName: file.name, rows: [row(2, null), row(3, null), row(4, null), row(5, "unknown role 'DOYEN'"), row(6, 'email is not valid'), row(7, 'login already exists')] });
  }

  confirmImport(): Observable<UserImportResult> {
    const added = [20, 21, 22].map((id) => account(id, 'Imp' + id, 'Ported', ['JURY'], true, null));
    this.users = [...added, ...this.users];
    return of({
      createdCount: 3,
      rejectedCount: 3,
      accounts: added.map((u, i) => ({ line: i + 2, name: `${u.firstName} ${u.lastName}`, email: u.email, emailSent: i !== 0 }))
    });
  }
}

describe('UsersComponent', () => {
  let component: UsersComponent;
  let fixture: ComponentFixture<UsersComponent>;
  let api: FakeUserAdminApi;

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    await TestBed.configureTestingModule({
      imports: [UsersComponent],
      providers: [
        provideRouter([]),
        { provide: UserAdminApi, useClass: FakeUserAdminApi },
        { provide: RoleApi, useValue: { list: () => of(ROLES) } },
        { provide: AuthService, useValue: { can: () => true } },
        // the signed-in administrator belongs to SJI and SJM
        { provide: ProfileApi, useValue: { me: () => of({ firstName: 'Dan', lastName: 'Admin', email: 'd.admin@test.local', schools: ['SJI', 'SJM'] }) } }
      ]
    }).compileComponents();
    api = TestBed.inject(UserAdminApi) as FakeUserAdminApi;
  });

  function load(): void {
    fixture = TestBed.createComponent(UsersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    tick(50);
    fixture.detectChanges();
  }

  it('loads the first page and the cards from the backend figures', fakeAsync(() => {
    load();
    expect(component.users().length).toBe(8);
    expect(component.total()).toBe(8);
    expect(component.stats().total).toBe(8);
    expect(component.stats().active).toBe(7);
    expect(component.stats().deactivated).toBe(1);
    expect(component.stats().neverSignedIn).toBe(2);
    expect(component.stats().jury).toBe(4);
  }));

  it('asks the backend to filter by role, status and school instead of filtering in the browser', fakeAsync(() => {
    load();
    component.setRole('JURY');
    expect(api.lastQuery?.role).toBe('JURY');
    expect(component.users().length).toBe(3);

    component.setRole('');
    component.setStatus('deactivated');
    expect(api.lastQuery?.status).toBe('deactivated');
    expect(component.users().map((u) => u.email)).toEqual(['a.off@test.local']);

    component.setStatus('');
    component.setSchool('SJM');
    expect(api.lastQuery?.school).toBe('SJM');
    expect(component.users().length).toBe(0);
  }));

  it('waits for a pause in typing before searching, then goes back to the first page', fakeAsync(() => {
    load();
    component.onSearch('s.jury@');
    expect(component.searchText()).toBe('s.jury@');
    expect(api.lastQuery?.q).toBe('');           // nothing sent yet
    tick(300);
    expect(api.lastQuery?.q).toBe('s.jury@');
    expect(component.users().map((u) => u.firstName)).toEqual(['Sam']);
    expect(component.pageIndex()).toBe(0);
  }));

  it('"Review accounts" shows only the active accounts that never signed in', fakeAsync(() => {
    load();
    component.reviewAccounts();
    expect(api.lastQuery?.status).toBe('never');
    expect(component.users().map((u) => u.firstName)).toEqual(['Cara', 'Marc']);
  }));

  it('pages through the accounts', fakeAsync(() => {
    api.users = [...api.users, ...Array.from({ length: 30 }, (_, i) => account(200 + i, 'User', 'N' + i, ['JURY']))];
    load();
    expect(component.total()).toBe(38);
    expect(component.totalPages()).toBe(2);
    expect(component.users().length).toBe(25);
    component.goTo(1);
    expect(component.pageIndex()).toBe(1);
    expect(component.users().length).toBe(13);
    component.goTo(5);                            // out of range: ignored
    expect(component.pageIndex()).toBe(1);
  }));

  it('shows Web for office roles, Mobile for the jury and both for mixed roles (D10)', fakeAsync(() => {
    load();
    const access = (email: string): string => component.accessKey(component.users().find((u) => u.email === email)!);
    expect(access('d.admin@test.local')).toBe('users.access.web');
    expect(access('p.chair@test.local')).toBe('users.access.mobile');
    expect(access('m.both@test.local')).toBe('users.access.both');
  }));

  it('refuses an e-mail already used, then creates the account without ever showing a password', fakeAsync(() => {
    load();
    component.openDialog();
    fixture.detectChanges();
    expect(document.body.querySelector('input[type="email"]')).not.toBeNull();
    component.form.patchValue({ firstName: 'Jean', lastName: 'Fotso', email: 'S.Jury@test.local', roles: ['JURY'], schools: ['SJI'] });
    component.save();
    expect(component.errors().email).withContext('said under the e-mail').toContain('already used');

    component.form.patchValue({ email: 'j.fotso@test.local', roles: ['PRESIDENT', 'AUDITEUR'], schools: ['SJI', 'SJM'] });
    component.save();
    expect(component.dialogOpen()).toBeFalse();
    expect(component.users()[0].roles).toEqual(['PRESIDENT', 'AUDITEUR']);
    expect(component.users()[0].schools).toEqual(['SJI', 'SJM']);
    expect(component.stats().total).toBe(9);
    // the e-mail could not be sent in this test: the toast says so, and no password is displayed anywhere
    expect(component.toast()).toContain('could not be sent');
    fixture.detectChanges();
    expect(document.body.querySelector('.pw code')).toBeNull();
    expect(document.body.textContent).not.toContain('Temp-Pass');
    flush();
  }));

  it('asks for confirmation before deactivating, and reactivates straight away', fakeAsync(() => {
    load();
    const sam = component.users().find((u) => u.firstName === 'Sam')!;
    component.toggleActive(sam);
    expect(component.pending()).toEqual({ action: 'deactivate', user: sam });
    expect(api.users.find((u) => u.id === sam.id)!.active).toBeTrue();   // nothing happened yet

    component.confirmPending();
    expect(component.pending()).toBeNull();
    expect(api.users.find((u) => u.id === sam.id)!.active).toBeFalse();
    expect(component.stats().deactivated).toBe(2);

    const off = component.users().find((u) => u.firstName === 'Aicha')!;
    component.toggleActive(off);                 // reactivation: no dialog
    expect(component.pending()).toBeNull();
    expect(api.users.find((u) => u.id === off.id)!.active).toBeTrue();
    flush();
  }));

  it('does not deactivate when the confirmation is cancelled', fakeAsync(() => {
    load();
    const sam = component.users().find((u) => u.firstName === 'Sam')!;
    component.toggleActive(sam);
    component.pending.set(null);
    component.confirmPending();
    expect(api.users.find((u) => u.id === sam.id)!.active).toBeTrue();
  }));

  it('resets a password after confirmation: the new password is only e-mailed', fakeAsync(() => {
    load();
    const sam = component.users().find((u) => u.firstName === 'Sam')!;
    component.askReset(sam);
    expect(component.pending()).toEqual({ action: 'reset', user: sam });
    component.confirmPending();
    expect(component.pending()).toBeNull();
    expect(component.toast()).toContain('e-mailed');
    expect(component.users().find((u) => u.id === sam.id)!.mustChangePassword).toBeTrue();
    flush();
  }));

  it('deletes an account after confirmation', fakeAsync(() => {
    load();
    const off = component.users().find((u) => u.firstName === 'Aicha')!;
    component.askDelete(off);
    component.confirmPending();
    expect(component.users().some((u) => u.id === off.id)).toBeFalse();
    expect(component.stats().total).toBe(7);
    flush();
  }));

  it('does not delete anything when the confirmation is cancelled', fakeAsync(() => {
    load();
    component.askDelete(component.users()[0]);
    component.pending.set(null);
    component.confirmPending();
    expect(component.stats().total).toBe(8);
  }));

  it('shows the names of the roles as they are in the database, and what each one allows', fakeAsync(() => {
    api.users = [...api.users, account(9, 'Nina', 'Sec', ['SECRETARY_SJI'])];
    load();
    const page = fixture.nativeElement as HTMLElement;
    const row = [...page.querySelectorAll('.tb .tr')].find((r) => r.textContent?.includes('Nina'))!;
    expect(row.querySelector('.rl')?.textContent).toBe('Secretary');
    expect(component.accessKey(component.users().find((u) => u.firstName === 'Nina')!)).toBe('users.access.web');

    const rights = page.querySelector('.card.roles')!.textContent!;
    expect(rights).toContain('Academic Officer');
    expect(rights).toContain('Import marks, Correct a mark, Enter resit marks');
    expect(rights).toContain('Secretary');
    expect(rights).not.toContain('Old role');
    expect(page.querySelector('.card.roles a')?.getAttribute('href')).toBe('/administration/roles');
  }));

  it('offers a school role whenever its school is among the selected schools, and prunes only incompatible roles', fakeAsync(() => {
    load();
    const offered = () => component.formRoles().map((r) => r.code);
    component.openDialog();
    expect(offered()).toContain('SECRETARY_SJI');
    expect(offered()).not.toContain('OLD_ROLE');

    // Selecting SJI + SJM keeps SECRETARY_SJI offered alongside default roles
    component.form.patchValue({ schools: ['SJI', 'SJM'], roles: ['SECRETARY_SJI', 'AUDITEUR'] });
    expect(offered()).toContain('SECRETARY_SJI');
    expect(component.form.controls.roles.value).toEqual(['SECRETARY_SJI', 'AUDITEUR']);

    // Removing SJI drops only SECRETARY_SJI while keeping shared AUDITEUR
    component.form.patchValue({ schools: ['SJM'] });
    expect(offered()).not.toContain('SECRETARY_SJI');
    expect(component.form.controls.roles.value).withContext('only the role of the removed school is pruned').toEqual(['AUDITEUR']);
    flush();
  }));

  it('keeps the deactivated role that an account already has', fakeAsync(() => {
    api.users = [account(9, 'Nina', 'Sec', ['OLD_ROLE'])];
    load();
    component.openDialog(component.users()[0]);
    expect(component.form.controls.roles.value).toEqual(['OLD_ROLE']);
    component.save();
    expect(api.users[0].roles).toEqual(['OLD_ROLE']);
    flush();
  }));

  it('never offers the Administrator role for another account, only on the administrator itself', fakeAsync(() => {
    load();
    const offered = () => component.formRoles().map((r) => r.code);
    component.openDialog();
    expect(offered()).not.toContain('ADMIN');
    component.openDialog(component.users().find((u) => u.firstName === 'Rita')!);
    expect(offered()).not.toContain('ADMIN');
    component.openDialog(component.users().find((u) => u.firstName === 'Dan')!);
    expect(offered()).toContain('ADMIN');
    // the single Administrator account keeps its role and serves every school: both pickers are locked
    expect(component.form.controls.roles.disabled).toBeTrue();
    expect(component.form.controls.roles.value).toEqual(['ADMIN']);
    expect(component.form.controls.schools.disabled).toBeTrue();
    expect(component.form.controls.schools.value).toEqual(['SJI']);
    component.openDialog();
    expect(component.form.controls.roles.enabled).toBeTrue();   // a new account unlocks them again
    expect(component.form.controls.schools.enabled).toBeTrue();
    flush();
  }));

  it('allows selecting multiple roles and multiple schools, validates both, and previews Web/Mobile access', fakeAsync(() => {
    load();
    component.openDialog();
    expect(component.roleOptions().map((o) => o.value)).toEqual(['GESTIONNAIRE', 'JURY', 'PRESIDENT', 'AUDITEUR', 'SECRETARY_SJI']);
    expect(component.roleOptions().find((o) => o.value === 'JURY')?.badge).toBe('Mobile');
    expect(component.roleOptions().find((o) => o.value === 'AUDITEUR')?.badge).toBe('Web');
    expect(component.schoolOptions().map((o) => o.value)).toEqual(['SJI', 'SJM']);
    // nothing is preselected when the admin manages multiple schools
    expect(component.form.controls.roles.value).toEqual([]);
    expect(component.form.controls.schools.value).toEqual([]);
    expect(component.selectedAccessKey()).toBeNull();

    component.form.patchValue({ firstName: 'Ana', lastName: 'Bell', email: 'ana.bell@test.local' });
    component.save();
    expect(component.errors()).toEqual({ roles: 'Choose at least one role.', schools: 'Choose at least one school.' });
    component.form.patchValue({ roles: ['JURY'] });
    expect(component.errors().roles).withContext('gone as soon as it is corrected').toBeUndefined();
    expect(component.selectedAccessKey()).toBe('users.access.mobile');
    component.form.patchValue({ roles: ['JURY', 'AUDITEUR'] });
    expect(component.selectedAccessKey()).toBe('users.access.both');
    component.save();
    expect(component.errors()).toEqual({ schools: 'Choose at least one school.' });
    expect(component.dialogOpen()).toBeTrue();
    component.form.patchValue({ schools: ['SJI', 'SJM'] });
    component.save();
    expect(component.dialogOpen()).toBeFalse();
    expect(component.users()[0].roles).toEqual(['JURY', 'AUDITEUR']);
    expect(component.users()[0].schools).toEqual(['SJI', 'SJM']);
    flush();
  }));

  it('opens a multi-role and multi-school account with all of its roles and schools preselected', fakeAsync(() => {
    api.users = api.users.map((u) => (u.email === 'm.both@test.local' ? { ...u, schools: ['SJI', 'SJM'] as SchoolCode[] } : u));
    load();
    const both = component.users().find((u) => u.email === 'm.both@test.local')!;
    component.openDialog(both);
    expect(component.form.controls.roles.value).toEqual(['GESTIONNAIRE', 'JURY']);
    expect(component.form.controls.schools.value).toEqual(['SJI', 'SJM']);
    expect(component.selectedAccessKey()).toBe('users.access.both');
    flush();
  }));

  it('imports the ready rows of a file and reports the e-mails that could not be sent', fakeAsync(() => {
    load();
    component.openImport();
    const file = new File(['x'], 'users.csv');
    component.onFile({ target: { files: [file], value: '' } } as unknown as Event);
    expect(component.readyRows()).toBe(3);
    expect(component.errorRows()).toBe(3);
    component.confirmImport();
    expect(component.stats().total).toBe(11);
    expect(component.toast()).toContain('1 e-mails could not be sent');
    flush();
    expect(api.users.length).toBe(11);
  }));
});
