import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_BASE_URL } from '../../../core/config/api.config';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { SchoolsComponent, suggestCode } from './schools.component';

const URL = `${API_BASE_URL}/schools`;

function backendSchool(id: number, code: string, libelle: string, more: object = {}) {
  return {
    id,
    code,
    libelle,
    actif: true,
    couleur: 'BLUE',
    domaineEmail: 'eng.university.edu',
    email: 'contact@university.edu',
    telephone: '+237 600 000 000',
    adresse: 'Campus North',
    logo: null,
    filieres: 3,
    classes: 5,
    utilisateursExclusifs: 2,
    modifiable: true,
    copie: null,
    ...more
  };
}

const ENG = backendSchool(1, 'ENG', 'Engineering School', { couleur: 'BLUE', utilisateursExclusifs: 4 });
const BIZ = backendSchool(2, 'BIZ', 'Business School', { couleur: 'RED', domaineEmail: null, utilisateursExclusifs: 0 });

describe('SchoolsComponent', () => {
  let fixture: ComponentFixture<SchoolsComponent>;
  let page: SchoolsComponent;
  let http: HttpTestingController;
  let reloadContextSpy: jasmine.Spy;

  function open(schools: object[]): void {
    fixture = TestBed.createComponent(SchoolsComponent);
    page = fixture.componentInstance;
    http.expectOne(URL).flush(schools);
    fixture.detectChanges();
  }

  const rows = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.tb .tr:not(.h)')];
  const button = (row: HTMLElement, name: string) => row.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`);
  const panel = () => document.querySelector<HTMLElement>('.pn');
  const dialog = () => document.querySelector<HTMLElement>('.dg')!;

  beforeEach(() => {
    reloadContextSpy = jasmine.createSpy('reload');
    TestBed.configureTestingModule({
      imports: [SchoolsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SchoolContextService, useValue: { reload: reloadContextSpy } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture?.destroy();
    http.verify();
  });

  it('suggests an uppercase accent-free code from the school name', () => {
    expect(suggestCode('Faculty of Science')).toBe('FOS');
    expect(suggestCode('École Supérieure de Droit')).toBe('ESDD');
    expect(suggestCode('Architecture')).toBe('ARCH');
  });

  it('lists schools with their state, colour, counts and visible View button', () => {
    open([ENG, BIZ]);

    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Engineering School');
    expect(rows()[0].textContent).toContain('Active');
    expect(rows()[0].textContent).toContain('Blue');
    expect(button(rows()[0], 'View')).not.toBeNull();
    expect(rows()[1].textContent).toContain('Red');
  });

  it('opens the centered view modal with settings and contacts, then switches to edit', () => {
    open([ENG, BIZ]);
    expect(page.stats().total).toBe(2);
    expect(page.stats().active).toBe(2);
    expect(page.stats().programmes).toBe(6);

    button(rows()[0], 'View')!.click();
    fixture.detectChanges();

    expect(panel()!.classList.contains('sc-modal')).toBeTrue();
    expect(panel()!.textContent).toContain('Engineering School');
    expect(panel()!.textContent).toContain('eng.university.edu');
    expect(panel()!.textContent).toContain('Campus North');
    panel()!.querySelector<HTMLButtonElement>('footer .p')!.click();
    expect(page.panel()).toBe('form');
    expect(page.code()).toBe('ENG');
  });

  it('creates an empty school and reloads the school context', () => {
    open([ENG]);
    page.edit(null);
    fixture.detectChanges();
    expect(panel()!.querySelectorAll('.color-opt').length).toBe(6);

    page.onNameInput('Faculty of Law');
    expect(page.code()).toBe('FOL');
    page.color.set('GREEN');
    page.emailDomain.set('law.university.edu');
    page.save();

    const post = http.expectOne({ method: 'POST', url: URL });
    expect(post.request.body).toEqual({
      code: 'FOL',
      libelle: 'Faculty of Law',
      couleur: 'GREEN',
      domaineEmail: 'law.university.edu',
      email: null,
      telephone: null,
      adresse: null,
      copieDe: null
    });
    const created = backendSchool(3, 'FOL', 'Faculty of Law', { couleur: 'GREEN' });
    post.flush(created);
    http.expectOne(URL).flush([ENG, created]);

    expect(page.panel()).toBeNull();
    expect(reloadContextSpy).toHaveBeenCalled();
    expect(page.toast()).toContain('Faculty of Law');
  });

  it('creates a school as a copy of an existing school and shows the copy counts in the toast', () => {
    open([ENG, BIZ]);
    page.edit(null);
    page.onNameInput('Applied Sciences');
    page.setStartMode('copy');
    page.copyFromId.set(1);
    page.color.set('TEAL');
    page.save();

    const post = http.expectOne({ method: 'POST', url: URL });
    expect(post.request.body.copieDe).toBe(1);
    const created = backendSchool(3, 'AS', 'Applied Sciences', {
      couleur: 'TEAL',
      copie: { cycles: 2, niveaux: 5, filieres: 3, specialites: 2, parametres: 4, regles: 1, roles: 1 }
    });
    post.flush(created);
    http.expectOne(URL).flush([ENG, BIZ, created]);

    expect(page.toast()).toContain('2 cycles');
    expect(page.toast()).toContain('3 programmes');
  });

  it('validates fields inline before calling the server', () => {
    open([ENG]);
    page.edit(null);
    page.save();

    expect(page.nameError()).toContain('Give the school a name');
    expect(page.codeError()).toContain('short code');

    page.onNameInput('Engineering School');
    page.checkName();
    expect(page.nameError()).toContain('already has this name');

    page.onCodeInput('ENG');
    page.checkCode();
    expect(page.codeError()).toContain('already uses this code');

    page.emailDomain.set('not a domain');
    page.checkDomain();
    expect(page.domainError()).toContain('valid domain');
  });

  it('asks for confirmation with exclusive user count before deactivating, and displays last-active refusal', () => {
    open([ENG]);
    button(rows()[0], 'Deactivate')!.click();
    fixture.detectChanges();

    expect(dialog().textContent).toContain('4 active accounts');
    expect(dialog().textContent).toContain('Nothing is deleted');
    page.confirmDeactivate();

    const patch = http.expectOne({ method: 'PATCH', url: `${URL}/1/status` });
    expect(patch.request.body).toEqual({ actif: false });
    patch.flush({}, { status: 422, statusText: 'Unprocessable Entity' });
    fixture.detectChanges();

    expect(dialog().textContent).toContain('At least one school must stay active');
    page.cancelPending();
  });

  it('reactivates a deactivated school immediately and refreshes context', () => {
    const off = backendSchool(2, 'BIZ', 'Business School', { actif: false });
    open([ENG, off]);

    button(rows()[1], 'Reactivate')!.click();
    const patch = http.expectOne({ method: 'PATCH', url: `${URL}/2/status` });
    expect(patch.request.body).toEqual({ actif: true });
    patch.flush({ ...off, actif: true });
    http.expectOne(URL).flush([ENG, { ...off, actif: true }]);

    expect(reloadContextSpy).toHaveBeenCalled();
    expect(page.toast()).toContain('Business School');
  });

  it('rejects unsupported logo types such as SVG without calling the server', async () => {
    open([ENG]);
    page.edit(page.schools()![0]);
    const svg = new File(['<svg></svg>'], 'logo.svg', { type: 'image/svg+xml' });
    await page.onLogoSelected({ target: { files: [svg], value: 'logo.svg' } } as unknown as Event);

    expect(page.logoError()).toContain('PNG, JPEG or WebP');
    expect(page.logoAction()).toBe('keep');
  });
});
