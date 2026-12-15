import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HttpAcademicYearApi } from './academic-year.api';

const YEAR = {
  id: 7,
  libelle: '2026-2027',
  dateDebut: '2026-10-01',
  dateFin: '2027-07-31',
  statut: 'PLANIFIEE',
  semestres: [
    { id: 13, rang: 1, libelle: 'Semestre 1', dateDebut: '2026-10-01', dateFin: '2027-02-28' },
    { id: 14, rang: 2, libelle: 'Semestre 2', dateDebut: '2027-03-01', dateFin: '2027-07-31' }
  ]
};

describe('HttpAcademicYearApi (real backend contract)', () => {
  let api: HttpAcademicYearApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(HttpAcademicYearApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the years and their semesters', () => {
    let label = '';
    let ranks: number[] = [];
    api.list().subscribe((years) => {
      label = years[0].label;
      ranks = years[0].semesters.map((s) => s.rank);
    });
    http.expectOne('/api/v1/academic-years').flush([YEAR]);
    expect(label).toBe('2026-2027');
    expect(ranks).toEqual([1, 2]);
  });

  it('creates a year with the French field names of the backend', () => {
    api.create({ label: '2026-2027', start: '2026-10-01', end: '2027-07-31' }).subscribe();
    const req = http.expectOne('/api/v1/academic-years');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ libelle: '2026-2027', dateDebut: '2026-10-01', dateFin: '2027-07-31', motif: null });
    req.flush(YEAR);
  });

  it('sends the semesters and the reason when editing', () => {
    api
      .update(7, {
        label: '2026-2027',
        start: '2026-10-01',
        end: '2027-07-31',
        semesters: [{ rank: 2, label: 'Semestre 2', start: '2027-03-02', end: '2027-07-31' }],
        reason: 'Rentrée décalée'
      })
      .subscribe();
    const req = http.expectOne('/api/v1/academic-years/7');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.semestres).toEqual([{ rang: 2, libelle: 'Semestre 2', dateDebut: '2027-03-02', dateFin: '2027-07-31' }]);
    expect(req.request.body.motif).toBe('Rentrée décalée');
    req.flush(YEAR);
  });

  it('changes the status, then reads the open year again for the header', () => {
    api.changeStatus(7, 'OUVERTE', '').subscribe();
    const req = http.expectOne('/api/v1/academic-years/7/status');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ statut: 'OUVERTE', motif: null });
    req.flush({ ...YEAR, statut: 'OUVERTE' });
    http.expectOne('/api/v1/academic-years/current').flush({ ...YEAR, statut: 'OUVERTE' });
    expect(api.currentYear()?.label).toBe('2026-2027');
  });

  it('knows when no year is open (204)', () => {
    api.refreshCurrent();
    http.expectOne('/api/v1/academic-years/current').flush(null, { status: 204, statusText: 'No Content' });
    expect(api.currentYear()).toBeNull();
  });
});
