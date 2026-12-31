import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HttpAuthApi } from './auth.api';

const BACKEND_ANSWER = {
  accessToken: 'jwt',
  tokenType: 'Bearer',
  expiresInSeconds: 7200,
  user: { id: 1, login: 'admin', nom: 'Administrateur', prenom: 'Démo', email: 'admin@demo.local', roles: ['ADMIN'] },
  dashboardPath: '/admin/dashboard',
  menu: ['users'],
  roleLabel: 'Administrateur',
  permissions: ['MANAGE_USERS'],
  mustChangePassword: false,
  idleTimeoutSeconds: 1800
};

import { MobileOnlyAccountError } from '../models/auth-errors';

describe('HttpAuthApi (real backend contract)', () => {
  let api: HttpAuthApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(HttpAuthApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the e-mail as "login" and maps the backend answer', () => {
    let result: unknown;
    api.login({ email: '  admin@demo.local ', password: 'Demo@2026' }).subscribe((r) => (result = r));
    const req = http.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ login: 'admin@demo.local', password: 'Demo@2026', client: 'WEB', deviceId: jasmine.any(String) });
    req.flush(BACKEND_ANSWER);
    expect(result).toEqual({
      accessToken: 'jwt',
      email: 'admin@demo.local',
      fullName: 'Démo Administrateur',
      roles: ['ADMIN'],
      roleLabel: 'Administrateur',
      permissions: ['MANAGE_USERS'],
      mustChangePassword: false,
      dashboardPath: '/admin/dashboard',
      expiresInSeconds: 7200,
      idleTimeoutSeconds: 1800
    });
  });

  it('falls back to the login when the account has no e-mail', () => {
    let email = '';
    api.login({ email: 'admin', password: 'x' }).subscribe((r) => (email = r.email));
    http.expectOne('/api/v1/auth/login').flush({ ...BACKEND_ANSWER, user: { ...BACKEND_ANSWER.user, email: null } });
    expect(email).toBe('admin');
  });

  it('changes the temporary password with PUT /me/password and the new token', () => {
    let changed: { accessToken: string } | undefined;
    api.changePassword('jwt', 'Old@2026x', 'New@2026xyz').subscribe((r) => (changed = r));
    const req = http.expectOne('/api/v1/me/password');
    expect(req.request.method).toBe('PUT');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt');
    expect(req.request.body).toEqual({ currentPassword: 'Old@2026x', newPassword: 'New@2026xyz' });
    req.flush({ accessToken: 'new-jwt', tokenType: 'Bearer', expiresInSeconds: 28800 });
    expect(changed?.accessToken).toBe('new-jwt');
  });

  it('turns the 403 WRONG_CLIENT answer into a MobileOnlyAccountError', () => {
    let error: unknown;
    api.login({ email: 'mbarga@demo.local', password: 'x' }).subscribe({ error: (e) => (error = e) });
    http
      .expectOne('/api/v1/auth/login')
      .flush({ status: 403, message: 'Use the application provided for your role', details: ['WRONG_CLIENT'] }, { status: 403, statusText: 'Forbidden' });
    expect(error instanceof MobileOnlyAccountError).toBeTrue();
  });

  it('keeps a plain 403 (deactivated account) as an HTTP error', () => {
    let error: unknown;
    api.login({ email: 'x@demo.local', password: 'x' }).subscribe({ error: (e) => (error = e) });
    http.expectOne('/api/v1/auth/login').flush({ status: 403, message: 'Account disabled', details: [] }, { status: 403, statusText: 'Forbidden' });
    expect(error instanceof MobileOnlyAccountError).toBeFalse();
  });
});
