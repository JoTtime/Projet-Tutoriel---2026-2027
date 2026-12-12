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

  it('updates my names with PUT /me and never sends the e-mail', () => {
    let result: unknown;
    api.update({ firstName: 'Anna', lastName: 'Ngo' }).subscribe((r) => (result = r));
    const req = http.expectOne('/api/v1/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ prenom: 'Anna', nom: 'Ngo' });
    req.flush({ login: 'anna', nom: 'Ngo', prenom: 'Anna', email: 'anna@saintjean.cm', ecoles: ['SJI'] });
    expect(result).toEqual({ firstName: 'Anna', lastName: 'Ngo', email: 'anna@saintjean.cm', schools: ['SJI'] });
  });

  it('changes the password with PUT /me/password', () => {
    let token = '';
    api.changePassword('Old@2026x', 'New@2026xyz').subscribe((r) => (token = r.accessToken));
    const req = http.expectOne('/api/v1/me/password');
    expect(req.request.body).toEqual({ currentPassword: 'Old@2026x', newPassword: 'New@2026xyz' });
    req.flush({ accessToken: 'new-jwt', tokenType: 'Bearer', expiresInSeconds: 28800 });
    expect(token).toBe('new-jwt');
  });
});
