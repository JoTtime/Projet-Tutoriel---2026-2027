import { TestBed } from '@angular/core/testing';

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { SESSION_MAX_MS, TokenStorageService } from './token-storage.service';

describe('AuthService (12-hour mobile session, D16)', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => sessionStorage.clear());

  it('ends the session 12 hours after the sign-in', () => {
    const start = Date.now();
    new TokenStorageService().save('t', 's.fotso@saintjean.cm', ['JURY'], 'Samuel Fotso', start);
    const auth = TestBed.inject(AuthService);
    expect(auth.isAuthenticated(start + SESSION_MAX_MS - 60_000)).toBeTrue();
    expect(auth.isExpired(start + SESSION_MAX_MS - 60_000)).toBeFalse();
    expect(auth.isAuthenticated(start + SESSION_MAX_MS)).toBeFalse();
    expect(auth.isExpired(start + SESSION_MAX_MS)).toBeTrue();
  });

  it('gives the chair-only actions to the Jury Chair only', () => {
    new TokenStorageService().save('t', 's.fotso@saintjean.cm', ['JURY'], 'Samuel Fotso');
    expect(TestBed.inject(AuthService).isChair()).toBeFalse();
    expect(TestBed.inject(AuthService).hasMobileAccess()).toBeTrue();
  });
});
