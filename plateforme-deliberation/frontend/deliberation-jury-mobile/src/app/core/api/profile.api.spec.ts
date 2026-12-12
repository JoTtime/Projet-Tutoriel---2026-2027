import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HttpProfileApi } from './profile.api';

describe('HttpProfileApi (real backend contract)', () => {
  let api: HttpProfileApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(HttpProfileApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the profile from GET /me', () => {
    let result: unknown;
    api.me('ignored@test.local').subscribe((r) => (result = r));
    http.expectOne('/api/v1/me').flush({
      id: 4, login: 'jury', nom: 'Jury', prenom: 'Démo', email: 'jury@demo.local', actif: true,
      roles: ['JURY'], ecoles: ['SJI', 'SJM'], doitChangerMdp: false
    });
    expect(result).toEqual({
      email: 'jury@demo.local',
      firstName: 'Démo',
      lastName: 'Jury',
      roles: ['JURY'],
      school: 'Saint Jean Ingénieur · Saint Jean School of Management'
    });
  });

  it('updates my names with PUT /me and never sends the e-mail', () => {
    let result: { firstName: string } | undefined;
    api.update('Anna', 'Ngo').subscribe((r) => (result = r));
    const req = http.expectOne('/api/v1/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ prenom: 'Anna', nom: 'Ngo' });
    req.flush({ login: 'anna@saintjean.cm', nom: 'Ngo', prenom: 'Anna', email: 'anna@saintjean.cm', roles: ['JURY'], ecoles: ['SJI'] });
    expect(result?.firstName).toBe('Anna');
  });

  it('changes the password with PUT /me/password', () => {
    let token = '';
    api.changePassword('Old@2026x', 'New@2026xyz').subscribe((r) => (token = r.accessToken));
    const req = http.expectOne('/api/v1/me/password');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ currentPassword: 'Old@2026x', newPassword: 'New@2026xyz' });
    req.flush({ accessToken: 'new-jwt', tokenType: 'Bearer', expiresInSeconds: 43200 });
    expect(token).toBe('new-jwt');
  });
});
