import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ProfileApi } from '../../../core/api/profile.api';
import { API_BASE_URL } from '../../../core/config/api.config';
import { SchoolContextService } from '../../../core/services/school-context.service';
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

  /** Opens the page with these roles. notMine: permissions the signed-in person may not give. */
  function open(roles: object[], notMine: string[] = []): void {
    fixture = TestBed.createComponent(RolesComponent);
    page = fixture.componentInstance;
    http.expectOne(URL).flush(roles);
    http.expectOne(`${URL}/permissions`).flush(
      [
        ['MANAGE_USERS', 'ADMINISTRATION'],
        ['MANAGE_ROLES', 'ADMINISTRATION'],
        ['IMPORT_MARKS', 'MARKS'],
        ['CORRECT_MARK', 'MARKS']
      ].map(([code, domaine]) => ({ code, domaine, accordable: !notMine.includes(code) }))
    );
    fixture.detectChanges();
  }

  const rows = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.tb .tr:not(.h)')];
  const button = (row: HTMLElement, name: string) => row.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`);
  const panel = () => document.querySelector<HTMLElement>('.pn');
  const dialog = () => document.querySelector<HTMLElement>('.dg')!;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RolesComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ProfileApi, useValue: { me: () => of({ schools: ['SJI'] }) } },
        { provide: SchoolContextService, useValue: { schoolName: (code: string) => (code === 'SJI' ? 'Engineering School' : code) } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  it('marks the default roles, and the others with their school', () => {
    open([ADMIN, SECRETARY]);

    expect(rows()[0].querySelector('.tg')!.textContent).toBe('Default');
    expect(rows()[1].querySelector('.tg')!.textContent).toBe('SJI');
  });

  it('says in words what each role can do, and how many permissions are not written out', () => {
    open([ADMIN, SECRETARY, role(7, 'ALL', 'Everything', { permissions: ['MANAGE_USERS', 'MANAGE_ROLES', 'IMPORT_MARKS', 'CORRECT_MARK'] })]);

    const can = (row: HTMLElement) => row.querySelector('.can')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(can(rows()[0])).toBe('Manage user accounts, manage roles and permissions');
    expect(can(rows()[1])).toBe('Import marks');
    expect(can(rows()[2])).toBe('Manage user accounts, manage roles and permissions, import marks and 1 more');
    expect(rows()[0].querySelector('.ppl')!.textContent).toContain('1 person');
    expect(rows()[1].querySelector('.ppl')!.textContent).toContain('Nobody');
  });

  it('finds a role by its name or by what it can do', () => {
    open([ADMIN, SECRETARY]);

    page.search.set('ADMIN');
    expect(page.rows().map((row) => row.role.code)).toEqual(['ADMIN']);
    page.search.set('márks');
    expect(page.rows().map((row) => row.role.code)).toEqual(['SECRETAIRE']);
    page.search.set('nothing like this');
    fixture.detectChanges();
    expect(rows().length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('nothing like this');
  });

  it('opens a role to read it, then to edit it', () => {
    open([ADMIN, SECRETARY]);
    button(rows()[1], 'View')!.click();
    fixture.detectChanges();

    expect(panel()!.textContent).toContain('Secretary');
    expect([...panel()!.querySelectorAll('.held li')].map((li) => li.textContent)).toEqual(['Import marks']);
    panel()!.querySelector<HTMLButtonElement>('footer .p')!.click();
    expect(page.panel()).toBe('form');
    expect(page.name()).toBe('Secretary');
  });

  it('creates a role without ever asking for a school', () => {
    open([ADMIN]);
    page.edit(null);
    fixture.detectChanges();
    expect(panel()!.textContent).not.toContain('School');
    expect(page.ownerNote()).toContain('default role');

    page.name.set('  Secretary ');
    page.toggle('IMPORT_MARKS');
    page.save();
    const call = http.expectOne({ method: 'POST', url: URL });
    expect(call.request.body).toEqual({ libelle: 'Secretary', permissions: ['IMPORT_MARKS'] });
    call.flush(SECRETARY);
    http.expectOne(URL).flush([ADMIN, SECRETARY]);
    expect(page.panel()).toBeNull();
    expect(page.toast()).toBe('Role Secretary created');
  });

  it('tells someone of one school that the role will belong to it, and offers only what he or she may give', () => {
    open([{ ...ADMIN, modifiable: false }, SECRETARY], ['MANAGE_USERS', 'MANAGE_ROLES']);

    page.edit(null);
    expect(page.ownerNote()).toBe('It will belong to Engineering School.');
    expect(page.choices().map((choice) => choice.area)).toEqual(['MARKS']);
  });

  it('shows what each area contains before anything is typed or opened', () => {
    open([ADMIN]);
    page.edit(null);
    fixture.detectChanges();

    const areas = [...panel()!.querySelectorAll('.ah')].map((area) => [area.querySelector('b')!.textContent, area.querySelector('small')!.textContent]);
    expect(areas).toEqual([
      ['Administration', 'Manage user accounts, manage roles and permissions'],
      ['Marks', 'Import marks, correct a mark']
    ]);
    expect(page.choices().map((choice) => choice.open)).toEqual([false, false]);
    page.toggleArea('MARKS');
    expect(page.choices().map((choice) => choice.open)).toEqual([false, true]);
  });

  it('opens at once the areas where the role already has something', () => {
    open([ADMIN, SECRETARY]);
    page.edit(page.roles()![1]);
    expect(page.choices().map((choice) => [choice.area, choice.open, choice.chosen])).toEqual([
      ['ADMINISTRATION', false, 0],
      ['MARKS', true, 1]
    ]);
  });

  it('ticks a whole area at once, then unticks it', () => {
    open([ADMIN]);
    page.edit(null);
    page.toggle('MANAGE_USERS');
    page.toggleAll(['IMPORT_MARKS', 'CORRECT_MARK']);
    expect([...page.ticked()]).toEqual(['MANAGE_USERS', 'IMPORT_MARKS', 'CORRECT_MARK']);
    page.toggleAll(['IMPORT_MARKS', 'CORRECT_MARK']);
    expect([...page.ticked()]).toEqual(['MANAGE_USERS']);
  });

  it('says under each field what is missing, before calling the server', () => {
    open([ADMIN, SECRETARY]);
    page.edit(null);
    page.save();
    expect(page.nameError()).toBe('Give the role a name.');
    expect(page.permissionError()).toBe('Tick at least one permission.');

    page.name.set('sécretary');
    page.checkName();
    expect(page.nameError()).toContain('already has this name');
    page.name.set('Administrator');
    page.checkName();
    expect(page.nameError()).withContext('the translated name of a default role').toContain('already has this name');
  });

  it('changes a role, starting from the permissions it has', () => {
    open([ADMIN, SECRETARY]);
    button(rows()[1], 'Edit')!.click();
    page.name.set('Registrar');
    page.toggle('IMPORT_MARKS');
    page.toggle('CORRECT_MARK');
    page.save();

    const call = http.expectOne({ method: 'PUT', url: `${URL}/6` });
    expect(call.request.body).toEqual({ libelle: 'Registrar', permissions: ['CORRECT_MARK'] });
    call.flush(SECRETARY);
    http.expectOne(URL).flush([ADMIN, SECRETARY]);
  });

  it('does not call the server when nothing changed', () => {
    open([ADMIN]);
    page.edit(page.roles()![0]);
    page.save();
    http.expectNone({ method: 'PUT', url: `${URL}/1` });
    expect(page.panel()).toBeNull();
  });

  it('asks before leaving a form with changes', () => {
    open([ADMIN]);
    page.edit(null);
    page.close();
    expect(page.panel()).withContext('nothing typed: it closes at once').toBeNull();

    page.edit(null);
    page.name.set('Dean');
    page.onEscape();
    expect(page.panel()).toBe('form');
    expect(page.leaving()).toBeTrue();
    page.stay();
    expect(page.panel()).toBe('form');
    expect(page.name()).toBe('Dean');
    page.close();
    page.leave();
    expect(page.panel()).toBeNull();
  });

  it('keeps the form open and says why, under the right field, when the server refuses', () => {
    open([ADMIN]);
    page.edit(page.roles()![0]);
    expect(page.name()).toBe('Administrator');
    page.toggle('MANAGE_ROLES');
    page.save();
    const call = http.expectOne({ method: 'PUT', url: `${URL}/1` });
    expect(call.request.body.libelle).withContext('the name was not changed: the stored one stays').toBe('Administrateur');
    call.flush({}, { status: 422, statusText: 'Unprocessable' });
    expect(page.permissionError()).toContain('nobody else could manage the roles');

    page.save();
    http.expectOne({ method: 'PUT', url: `${URL}/1` }).flush({}, { status: 409, statusText: 'Conflict' });
    expect(page.nameError()).toContain('already has this name');

    page.save();
    http.expectNone({ method: 'POST', url: URL });
    http.expectOne({ method: 'PUT', url: `${URL}/1` }).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(page.saveError()).toContain('no longer manage the roles');
    expect(page.panel()).toBe('form');
  });

  it('explains why a role that someone has cannot be deleted, without calling the server', () => {
    open([ADMIN, SECRETARY]);
    button(rows()[0], 'Delete')!.click();
    fixture.detectChanges();

    expect(dialog().textContent).toContain('Administrator is still in use');
    expect(dialog().textContent).toContain('1 person has this role');
    expect(dialog().querySelectorAll('button').length).toBe(1);
    page.cancelPending();
  });

  it('deletes a role that nobody has, after a confirmation', () => {
    open([ADMIN, SECRETARY]);
    button(rows()[1], 'Delete')!.click();
    http.expectNone({ method: 'DELETE', url: `${URL}/6` });
    page.confirmPending();

    http.expectOne({ method: 'DELETE', url: `${URL}/6` }).flush(null);
    http.expectOne(URL).flush([ADMIN]);
    expect(page.pending()).toBeNull();
  });

  it('asks before deactivating a role, and activates it again at once', () => {
    const off = { ...SECRETARY, id: 8, actif: false };
    open([SECRETARY, off]);

    button(rows()[0], 'Deactivate')!.click();
    expect(page.pending()?.action).toBe('deactivate');
    page.confirmPending();
    const call = http.expectOne({ method: 'PATCH', url: `${URL}/6/status` });
    expect(call.request.body).toEqual({ actif: false });
    call.flush(SECRETARY);
    http.expectOne(URL).flush([SECRETARY, off]);
    fixture.detectChanges();

    button(rows()[1], 'Reactivate')!.click();
    const on = http.expectOne({ method: 'PATCH', url: `${URL}/8/status` });
    expect(on.request.body).toEqual({ actif: true });
    on.flush(SECRETARY);
    http.expectOne(URL).flush([SECRETARY]);
  });

  it('says in the same dialog why the last role that manages the roles stays active', () => {
    open([ADMIN]);
    button(rows()[0], 'Deactivate')!.click();
    page.confirmPending();
    http.expectOne({ method: 'PATCH', url: `${URL}/1/status` }).flush({}, { status: 422, statusText: 'Unprocessable' });
    http.expectOne(URL).flush([ADMIN]);
    fixture.detectChanges();

    expect(dialog().textContent).toContain('Administrator must stay active');
    expect(page.toast()).toBe('');
  });

  it('only lets a person read a role that he or she may not change', () => {
    open([{ ...ADMIN, modifiable: false }, SECRETARY]);

    expect(button(rows()[0], 'Edit')).toBeNull();
    expect(button(rows()[0], 'Deactivate')).toBeNull();
    expect(button(rows()[0], 'Delete')).toBeNull();
    button(rows()[0], 'View')!.click();
    fixture.detectChanges();
    expect(panel()!.querySelector('footer .p')).toBeNull();
    expect(panel()!.textContent).toContain('Only someone who manages every school');
  });
});
