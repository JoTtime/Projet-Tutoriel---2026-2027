import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ProfileApi } from '../../../core/api/profile.api';
import { API_BASE_URL } from '../../../core/config/api.config';
import { RolesComponent } from './roles.component';

const URL = `${API_BASE_URL}/roles`;
const ADMIN = role(1, 'ADMIN', 'Administrateur', { permissions: ['MANAGE_USERS', 'MANAGE_ROLES'], utilisateurs: 1 });
const SECRETARY = role(6, 'SECRETAIRE', 'Secretary', { ecole: 'SJI', permissions: ['IMPORT_MARKS'] });

function role(id: number, code: string, libelle: string, more: object = {}) {
  return { id, code, libelle, client: 'WEB', actif: true, ecole: null, permissions: [], utilisateurs: 0, modifiable: true, ...more };
}

describe('RolesComponent', () => {
  let fixture: ComponentFixture<RolesComponent>;
  let page: RolesComponent;
  let http: HttpTestingController;

  /** Opens the page with these roles. */
  function open(...roles: object[]): void {
    fixture = TestBed.createComponent(RolesComponent);
    page = fixture.componentInstance;
    http.expectOne(URL).flush(roles);
    http.expectOne(`${URL}/permissions`).flush([
      { code: 'MANAGE_USERS', domaine: 'ADMINISTRATION' },
      { code: 'MANAGE_ROLES', domaine: 'ADMINISTRATION' },
      { code: 'IMPORT_MARKS', domaine: 'MARKS' }
    ]);
    fixture.detectChanges();
  }

  const rows = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.tb .tr:not(.h)')];
  const button = (row: HTMLElement, name: string) => row.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RolesComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ProfileApi, useValue: { me: () => of({ schools: ['SJI', 'SJM'] }) } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  it('lists each role with its school, its permissions and its accounts', () => {
    open(ADMIN, SECRETARY);

    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Administrator');
    expect(rows()[0].textContent).toContain('Every school');
    expect(rows()[0].textContent).toContain('2 permissions');
    expect(rows()[1].textContent).toContain('Secretary');
    expect(rows()[1].textContent).toContain('Saint Jean Ingénieur');
    expect(rows()[1].textContent).toContain('Import marks');
  });

  it('groups the permissions to tick by area', () => {
    open(ADMIN);

    expect(page.groups()).toEqual([
      { area: 'ADMINISTRATION', permissions: ['MANAGE_USERS', 'MANAGE_ROLES'] },
      { area: 'MARKS', permissions: ['IMPORT_MARKS'] }
    ]);
  });

  it('creates a role for one school, or for every school', () => {
    open(ADMIN);
    expect(page.schoolOptions().map((o) => o.value)).toEqual(['ALL', 'SJI', 'SJM']);

    page.openDialog();
    page.name.set('  Secretary ');
    page.school.set('SJI');
    page.toggle('IMPORT_MARKS');
    page.save();
    const one = http.expectOne({ method: 'POST', url: URL });
    expect(one.request.body).toEqual({ libelle: 'Secretary', ecole: 'SJI', permissions: ['IMPORT_MARKS'] });
    one.flush(SECRETARY);
    http.expectOne(URL).flush([ADMIN, SECRETARY]);
    expect(page.dialogOpen()).toBeFalse();
    expect(page.toast()?.text).toBe('Role Secretary created');

    page.openDialog();
    page.name.set('Dean');
    page.school.set('ALL');
    page.toggle('IMPORT_MARKS');
    page.save();
    const shared = http.expectOne({ method: 'POST', url: URL });
    expect(shared.request.body.ecole).toBeNull();
    shared.flush(role(7, 'DEAN', 'Dean'));
    http.expectOne(URL).flush([ADMIN]);
  });

  it('asks for a name, a school and one permission before calling the server', () => {
    open(ADMIN);
    page.openDialog();

    page.save();
    expect(page.formError()).toBe('Give the role a name.');
    page.name.set('Secretary');
    page.save();
    expect(page.formError()).toBe('Choose a school.');
    page.school.set('SJI');
    page.save();
    expect(page.formError()).toBe('Tick at least one permission.');
  });

  it('renames a role and changes its permissions, starting from the ones it has', () => {
    open(ADMIN, SECRETARY);
    button(rows()[1], 'Change the role')!.click();
    expect(page.name()).toBe('Secretary');
    expect([...page.ticked()]).toEqual(['IMPORT_MARKS']);

    page.name.set('Registrar');
    page.toggle('IMPORT_MARKS');
    page.toggle('MANAGE_USERS');
    page.save();

    const call = http.expectOne({ method: 'PUT', url: `${URL}/6` });
    expect(call.request.body).toEqual({ libelle: 'Registrar', permissions: ['MANAGE_USERS'] });
    call.flush(SECRETARY);
    http.expectOne(URL).flush([ADMIN, SECRETARY]);
  });

  it('keeps the form open and says why when the name is taken or nobody could manage the roles any more', () => {
    open(ADMIN);
    page.openDialog(page.roles()![0]);
    expect(page.name()).toBe('Administrator');

    page.save();
    const call = http.expectOne({ method: 'PUT', url: `${URL}/1` });
    expect(call.request.body.libelle).withContext('the name was not changed: the stored one stays').toBe('Administrateur');
    call.flush({}, { status: 409, statusText: 'Conflict' });
    expect(page.formError()).toContain('already exists');

    page.save();
    http.expectOne({ method: 'PUT', url: `${URL}/1` }).flush({}, { status: 422, statusText: 'Unprocessable' });
    expect(page.formError()).toContain('at least one person');
    expect(page.dialogOpen()).toBeTrue();
  });

  it('deletes only a role that nobody has, after a confirmation', () => {
    open(ADMIN, SECRETARY);
    expect(button(rows()[0], 'Delete the role')!.disabled).toBeTrue();

    button(rows()[1], 'Delete the role')!.click();
    http.expectNone({ method: 'DELETE', url: `${URL}/6` });
    page.confirmPending();

    http.expectOne({ method: 'DELETE', url: `${URL}/6` }).flush(null);
    http.expectOne(URL).flush([ADMIN]);
  });

  it('asks before deactivating a role, and activates it again at once', () => {
    open(SECRETARY, { ...SECRETARY, id: 8, actif: false });

    button(rows()[0], 'Deactivate')!.click();
    expect(page.pending()?.action).toBe('deactivate');
    page.confirmPending();
    const off = http.expectOne({ method: 'PATCH', url: `${URL}/6/status` });
    expect(off.request.body).toEqual({ actif: false });
    off.flush(SECRETARY);
    http.expectOne(URL).flush([SECRETARY, { ...SECRETARY, id: 8, actif: false }]);
    fixture.detectChanges();

    button(rows()[1], 'Reactivate')!.click();
    const on = http.expectOne({ method: 'PATCH', url: `${URL}/8/status` });
    expect(on.request.body).toEqual({ actif: true });
    on.flush(SECRETARY);
    http.expectOne(URL).flush([SECRETARY]);
  });

  it('only shows a shared role to someone who does not manage every school', () => {
    open({ ...ADMIN, modifiable: false }, SECRETARY);

    expect(button(rows()[0], 'Change the role')).toBeNull();
    expect(button(rows()[0], 'Deactivate')).toBeNull();
    button(rows()[0], 'See the role')!.click();
    expect(page.readOnly()).toBeTrue();
    page.save();
    http.expectNone({ method: 'PUT', url: `${URL}/1` });
    expect(page.schoolOptions().map((o) => o.value)).toEqual(['SJI', 'SJM']);
  });
});
