import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AcademicYearsComponent } from './academic-years.component';

const semesters = (first: number) => [
  { id: first * 2, rang: 1, libelle: 'Semestre 1', dateDebut: `${first}-10-01`, dateFin: `${first + 1}-02-28` },
  { id: first * 2 + 1, rang: 2, libelle: 'Semestre 2', dateDebut: `${first + 1}-03-01`, dateFin: `${first + 1}-07-31` }
];
const year = (id: number, first: number, statut: string) => ({
  id,
  libelle: `${first}-${first + 1}`,
  dateDebut: `${first}-10-01`,
  dateFin: `${first + 1}-07-31`,
  statut,
  semestres: semesters(first)
});

describe('AcademicYearsComponent', () => {
  let component: AcademicYearsComponent;
  let fixture: ComponentFixture<AcademicYearsComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcademicYearsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(AcademicYearsComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/academic-years').flush([year(6, 2026, 'OUVERTE'), year(5, 2025, 'CLOTUREE'), year(4, 2024, 'ARCHIVEE')]);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('shows the open year first and counts the years per status', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(component.current()?.label).toBe('2026-2027');
    expect(text).toContain('2026-2027');
    expect(component.count('')).toBe(3);
    expect(component.count('CLOTUREE')).toBe(1);
  });

  it('refuses a label whose two years do not follow, without calling the server', () => {
    component.openCreate();
    component.form.patchValue({ label: '2026-2028', start: '2026-10-01', end: '2028-07-31' });
    component.save();
    expect(component.formError()).toContain('2026-2027');
  });

  it('asks a reason before editing the open year', () => {
    component.openEdit(component.current()!);
    component.save();
    expect(component.formError()).not.toBe('');
  });

  it('opens a year with what it holds and its history', () => {
    component.openDetail(component.years()[1]);
    http
      .expectOne('/api/v1/academic-years/5/content')
      .flush({ inscriptions: 600, classes: 37, enseignements: 688, notes: 35294, deliberations: { CLOTUREE: 34 } });
    http.expectOne('/api/v1/academic-years/5/history').flush([
      {
        id: 3,
        date: '2026-08-02T09:00:00Z',
        entite: 'AnneeAcademique',
        entiteId: 5,
        action: 'CLOSE',
        auteur: 'Démo Administrateur',
        motif: 'Fin de l’année',
        changements: [{ champ: 'statut', avant: 'OUVERTE', apres: 'CLOTUREE' }]
      }
    ]);
    fixture.detectChanges();
    expect(component.content()?.marks).toBe(35294);
    expect(component.deliberations().total).toBe(34);
    expect(component.history()?.[0].changes[0].after).toBe('CLOTUREE');
    expect(component.historyValue('statut', 'CLOTUREE')).toBe('Closed');
  });

  it('lists the deliberations that keep a year from closing', () => {
    component.askStatus(component.current()!, 'CLOTUREE');
    component.statusReason.set('Fin de l’année');
    component.confirmStatus();
    http
      .expectOne('/api/v1/academic-years/6/status')
      .flush(
        { message: '2 deliberation(s) of 2026-2027 are not closed yet: Génie logiciel · ING · level 4 · EN_COURS; Gestion · BTS · level 1 · OUVERTE' },
        { status: 422, statusText: 'Unprocessable Entity' }
      );
    expect(component.statusError()?.items).toEqual(['Génie logiciel · ING · level 4 · EN_COURS', 'Gestion · BTS · level 1 · OUVERTE']);
    expect(component.pending()).not.toBeNull();
  });

  it('lists the classes that have not deliberated yet', () => {
    component.askStatus(component.current()!, 'CLOTUREE');
    component.statusReason.set('Fin de l’année');
    component.confirmStatus();
    http
      .expectOne('/api/v1/academic-years/6/status')
      .flush(
        { message: 'The year 2026-2027 cannot be closed: 2 class(es) have no closed deliberation yet: ISI 3 (31 student(s)); GC 4 (12 student(s))' },
        { status: 422, statusText: 'Unprocessable Entity' }
      );
    expect(component.statusError()?.items).toEqual(['ISI 3 (31 student(s))', 'GC 4 (12 student(s))']);
    expect(component.statusError()?.text).toContain('2');
    expect(component.pending()).not.toBeNull();
  });

  // ---- coherence of the dates (the server checks the same rules again)

  const thisYear = new Date().getFullYear();
  const plannedAhead = (id: number, first: number) => ({
    id,
    label: `${first}-${first + 1}`,
    start: `${first}-10-01`,
    end: `${first + 1}-07-31`,
    status: 'PLANIFIEE' as const,
    semesters: [
      { id: id * 10, rank: 1 as const, label: 'Semestre 1', start: `${first}-10-01`, end: `${first + 1}-02-28` },
      { id: id * 10 + 1, rank: 2 as const, label: 'Semestre 2', start: `${first + 1}-03-01`, end: `${first + 1}-07-31` }
    ]
  });

  it('refuses a year planned far in the future (2080) without calling the server', () => {
    component.openCreate();
    component.form.patchValue({ label: '2080-2081', start: '2080-10-01', end: '2081-07-31' });
    component.save();
    expect(component.formError()).toContain(`${thisYear + 1}-${thisYear + 2}`);   // the latest year allowed today
    expect(component.saving()).toBeFalse();
  });

  it('refuses a year that lasts far too long or far too little', () => {
    component.openCreate();
    component.form.patchValue({ label: `${thisYear}-${thisYear + 1}`, start: `${thisYear}-01-01`, end: `${thisYear + 1}-12-31` });
    component.save();
    expect(component.formError()).toContain('5 and 14 months');

    component.form.patchValue({ start: `${thisYear}-12-01`, end: `${thisYear + 1}-01-10` });
    component.save();
    expect(component.formError()).toContain('5 and 14 months');
  });

  it('refuses dates that overlap an existing year', () => {
    component.openCreate();
    // 2025-2026 is in the list (2025-10-01 to 2026-07-31)
    component.form.patchValue({ label: '2025-2026', start: '2025-10-01', end: '2026-07-31' });
    component.save();
    expect(component.formError()).toContain('2025-2026');
  });

  it('keeps the label of an open year', () => {
    component.openEdit(component.current()!);
    component.form.patchValue({ label: '2027-2028', start: '2027-10-01', end: '2028-07-31', reason: 'Typo' });
    component.save();
    expect(component.formError()).toContain('cannot change');
  });

  it('explains why a year cannot be opened yet or closed yet', () => {
    // a planned year of next year starts in autumn of next year: still more than 30 days away
    const next = plannedAhead(7, thisYear + 1);
    component.years.set([next]);                                   // no other year is open
    expect(component.blocked(next, 'OUVERTE')).toContain(`${thisYear + 1}`);   // "starts on ... can be opened from ..."

    const stillRunning = { ...next, status: 'OUVERTE' as const, end: `${thisYear + 1}-12-31` };
    expect(component.blocked(stillRunning, 'CLOTUREE')).not.toBe('');
    // an archived year has nothing to explain
    expect(component.blocked({ ...next, status: 'ARCHIVEE' as const }, 'OUVERTE')).toBe('');
  });

  it('deletes a planned year created by mistake', () => {
    const mistake = plannedAhead(9, thisYear + 1);
    component.askStatus(mistake, 'SUPPRIMER');
    expect(component.needsReason('SUPPRIMER')).toBeFalse();
    component.confirmStatus();
    http.expectOne({ method: 'DELETE', url: '/api/v1/academic-years/9' }).flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/academic-years').flush([]);
    expect(component.pending()).toBeNull();
  });

  it('says why a year with data cannot be deleted', () => {
    component.askStatus(plannedAhead(9, thisYear + 1), 'SUPPRIMER');
    component.confirmStatus();
    http
      .expectOne({ method: 'DELETE', url: '/api/v1/academic-years/9' })
      .flush({ message: 'The year already holds data' }, { status: 409, statusText: 'Conflict' });
    expect(component.statusError()?.text).toContain('cannot be deleted');
    expect(component.pending()).not.toBeNull();
  });
});
