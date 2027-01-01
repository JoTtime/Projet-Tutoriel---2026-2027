import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { LoginResponse } from '../api/auth.api';
import { MockAuthApi } from './mock-auth.api';

describe('MockAuthApi', () => {
  let api: MockAuthApi;

  beforeEach(() => {
    api = TestBed.inject(MockAuthApi);
  });

  it('signs in a known e-mail address with its roles', fakeAsync(() => {
    let response: LoginResponse | undefined;
    api.login({ email: 'R.Tchinda@university.edu ', password: 'x' }).subscribe((r) => (response = r));
    tick(800);
    expect(response?.roles).toEqual(['GESTIONNAIRE']);
    expect(response?.mustChangePassword).toBeFalse();
  }));

  it('asks a person who never signed in to change the temporary password', fakeAsync(() => {
    let response: LoginResponse | undefined;
    api.login({ email: 'm.owona@university.edu', password: 'temporary' }).subscribe((r) => (response = r));
    tick(800);
    expect(response?.mustChangePassword).toBeTrue();
    api.changePassword(response!.accessToken, 'temporary', 'a-new-password').subscribe();
    tick(600);
    api.login({ email: 'm.owona@university.edu', password: 'a-new-password' }).subscribe((r) => (response = r));
    tick(800);
    expect(response?.mustChangePassword).toBeFalse();
  }));

  it('answers 401 for an unknown address and 403 for a deactivated account', fakeAsync(() => {
    const statuses: number[] = [];
    api.login({ email: 'nobody@university.edu', password: 'x' }).subscribe({
      error: (e: HttpErrorResponse) => statuses.push(e.status)
    });
    api.login({ email: 'a.bello@university.edu', password: 'x' }).subscribe({
      error: (e: HttpErrorResponse) => statuses.push(e.status)
    });
    tick(800);
    expect(statuses).toEqual([401, 403]);
  }));
});
