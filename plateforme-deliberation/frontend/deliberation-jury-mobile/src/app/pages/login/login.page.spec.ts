import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, flush, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { TokenStorageService } from '../../core/services/token-storage.service';
import { LoginPage } from './login.page';

/** Answer of POST /api/v1/auth/login (backend LoginResponse). */
function backendLogin(roles: string[], mustChangePassword = false) {
  return {
    accessToken: 'jwt',
    tokenType: 'Bearer',
    expiresInSeconds: 7200,
    user: { id: 1, login: 'x', nom: 'Fotso', prenom: 'Samuel', email: 'x@saintjean.cm', roles },
    dashboardPath: '/',
    menu: [],
    mustChangePassword
  };
}

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let page: LoginPage;
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    localStorage.removeItem('delibero.lang');
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideIonicAngular(), provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => sessionStorage.clear());

  function create(): void {
    fixture = TestBed.createComponent(LoginPage);
    page = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('asks for an e-mail address and a password, with no Google button', fakeAsync(() => {
    create();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('input[type="email"]')).not.toBeNull();
    expect(el.querySelector('#u')?.getAttribute('aria-label')).toBe('E-mail address');
    expect(el.querySelector('.google')).toBeNull();
    expect(el.querySelector('.picker')).toBeNull();
    fixture.destroy();
  }));

  it('shows a clear message when the e-mail address or the password is wrong', fakeAsync(() => {
    create();
    page.form.setValue({ email: 'nobody@saintjean.cm', password: 'secret' });
    page.submit();
    const req = http.expectOne('/api/v1/auth/login');
    expect(req.request.body).toEqual({ login: 'nobody@saintjean.cm', password: 'secret', client: 'MOBILE', deviceId: jasmine.any(String) });
    req.flush({ status: 401, message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });
    tick(100);
    fixture.detectChanges();
    expect(page.errorKey()).toBe('login.error.credentials');
    expect(fixture.nativeElement.querySelector('.srv').textContent).toContain('E-mail address or password is incorrect.');
    fixture.destroy();
  }));

  it('explains a locked account', fakeAsync(() => {
    create();
    page.form.setValue({ email: 'x@saintjean.cm', password: 'secret' });
    page.submit();
    http.expectOne('/api/v1/auth/login').flush({ status: 423 }, { status: 423, statusText: 'Locked' });
    tick(100);
    expect(page.errorKey()).toBe('login.error.locked');
    fixture.destroy();
  }));

  it('sends web roles to the web platform and keeps no session', fakeAsync(() => {
    create();
    page.form.setValue({ email: 'admin@demo.local', password: 'Demo@2026' });
    page.submit();
    http.expectOne('/api/v1/auth/login').flush(backendLogin(['ADMIN']));
    tick(100);
    expect(page.errorKey()).toBe('login.error.webOnly');
    expect(TestBed.inject(TokenStorageService).getToken()).toBeNull();
    fixture.destroy();
  }));

  it('opens the home screen for a Jury Member and a Jury Chair (D10)', fakeAsync(() => {
    create();
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    page.form.setValue({ email: 'jury@demo.local', password: 'Demo@2026' });
    page.submit();
    http.expectOne('/api/v1/auth/login').flush(backendLogin(['JURY']));
    // 650 ms for the check of the button before Home opens.
    tick(1000);
    expect(navigate).toHaveBeenCalledWith('/tabs/home', { replaceUrl: true });
    expect(TestBed.inject(TokenStorageService).getRoles()).toEqual(['JURY']);
    expect(TestBed.inject(TokenStorageService).getToken()).toBe('jwt');

    page.form.setValue({ email: 'president@demo.local', password: 'Demo@2026' });
    page.submit();
    http.expectOne('/api/v1/auth/login').flush(backendLogin(['PRESIDENT']));
    tick(1000);
    expect(TestBed.inject(TokenStorageService).getRoles()).toEqual(['PRESIDENT']);
    fixture.destroy();
  }));

  it('makes a new account change its temporary password first', fakeAsync(() => {
    create();
    page.form.setValue({ email: 'c.mballa@saintjean.cm', password: 'temporary' });
    page.submit();
    http.expectOne('/api/v1/auth/login').flush(backendLogin(['JURY'], true));
    tick(100);
    expect(page.view()).toBe('change');
    expect(TestBed.inject(TokenStorageService).getToken()).toBeNull();

    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    // Long enough but without a capital letter and a digit: the backend would refuse it.
    page.changeForm.setValue({ newPassword: 'a-long-password', confirm: 'a-long-password' });
    page.saveNewPassword();
    http.expectNone('/api/v1/me/password');

    page.changeForm.setValue({ newPassword: 'A-long-passw0rd', confirm: 'A-long-passw0rd' });
    page.saveNewPassword();
    const req = http.expectOne('/api/v1/me/password');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ currentPassword: 'temporary', newPassword: 'A-long-passw0rd' });
    // The server revokes the sign-in token and answers with a new one, which the app keeps.
    req.flush({ accessToken: 'jwt-new', tokenType: 'Bearer', expiresInSeconds: 7200, idleTimeoutSeconds: 1800 });
    tick(1000);
    expect(TestBed.inject(TokenStorageService).getToken()).toBe('jwt-new');
    fixture.destroy();
    flush();
  }));

  it('asks for a reset link by e-mail', fakeAsync(() => {
    create();
    page.form.controls.email.setValue('c.mballa@saintjean.cm');
    page.openForgot();
    page.sendReset();
    http.expectOne('/api/v1/auth/password-reset-requests').flush(null, { status: 204, statusText: 'No Content' });
    tick(100);
    expect(page.resetSent()).toBeTrue();
    page.backToSignIn();
    discardPeriodicTasks();
    fixture.destroy();
  }));
});
