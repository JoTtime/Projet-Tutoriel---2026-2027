import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HttpDeliberationApi } from './deliberation.api';

const SESSION = {
  id: 9,
  anneeAcademiqueId: 10,
  anneeLibelle: '2026-2027',
  ecoleCode: 'SJI',
  cycleId: 20,
  cycleCode: 'INGENIEUR',
  cycleLibelle: 'Ingénieur',
  filiereId: 30,
  filiereLibelle: 'Génie Logiciel',
  specialiteLibelle: null,
  classeId: 40,
  classeLibelle: 'ING1-GL',
  niveau: 1,
  statut: 'OUVERTE',
  regle: { id: 50, code: 'ING_N1_N2', version: 2, libelle: 'Annual credits >= 45' },
  president: {
    utilisateurId: 101,
    nom: 'Président',
    prenom: 'Paul',
    email: 'president.sji@saintjeaningenieur.org',
    roleJury: 'PRESIDENT',
    designeLe: '2026-12-30T09:00:00Z'
  },
  membres: [
    {
      utilisateurId: 102,
      nom: 'Jury',
      prenom: 'Judith',
      email: 'jury.sji@saintjeaningenieur.org',
      roleJury: 'MEMBRE',
      designeLe: '2026-12-30T09:00:00Z'
    }
  ],
  creePar: 'Gaëlle Officer',
  creeLe: '2026-12-30T09:00:00Z'
};

describe('HttpDeliberationApi (PB-28 backend contract)', () => {
  let api: HttpDeliberationApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(HttpDeliberationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists sessions filtered by academic year', () => {
    let classLabel = '';
    api.list(10).subscribe((rows) => (classLabel = rows[0].classLabel ?? ''));
    const req = http.expectOne('/api/v1/deliberations?anneeAcademiqueId=10');
    expect(req.request.method).toBe('GET');
    req.flush([SESSION]);
    expect(classLabel).toBe('ING1-GL');
  });

  it('opens a session using backend field names', () => {
    api
      .openSession({ academicYearId: 10, classId: 40, chairId: 101, memberIds: [102], reason: 'Initial' })
      .subscribe();
    const req = http.expectOne('/api/v1/deliberations');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      anneeAcademiqueId: 10,
      classeId: 40,
      presidentId: 101,
      membreIds: [102],
      motif: 'Initial'
    });
    req.flush(SESSION);
  });

  it('updates jury members on an open session', () => {
    api.updateJury(9, { chairId: 101, memberIds: [102, 103], reason: 'Added member' }).subscribe();
    const req = http.expectOne('/api/v1/deliberations/9/jury');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      presidentId: 101,
      membreIds: [102, 103],
      motif: 'Added member'
    });
    req.flush(SESSION);
  });
});
