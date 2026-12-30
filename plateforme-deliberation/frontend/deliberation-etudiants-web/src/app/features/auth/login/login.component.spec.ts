import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, flush, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { I18nService } from '../../../core/i18n/i18n.service';
import { LoginComponent } from './login.component';

/** Answer of POST /api/v1/auth/login (backend LoginResponse). */
function backendLogin(roles: string[], mustChangePassword = false) {
  return {
    accessToken: 'jwt',
    tokenType: 'Bearer',
    expiresInSeconds: 7200,
    user: { id: 1, login: 'x', nom: 'Fotso', prenom: 'Samuel', email: 'x@saintjean.cm', roles },
    dashboardPath: '/',
    menu: [],
    roleLabel: 'Auditeur',
    permissions: ['VIEW_AUDIT'],
    mustChangePassword
  };
}

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.clear();
    TestBed.inject(I18nService).use('en');
  });

  it('should not accept an empty form', () => {
    expect(component.form.invalid).toBeTrue();
  });

  it('asks for an e-mail address and a password', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('input[type="email"][formcontrolname="email"]')).not.toBeNull();
    expect(el.querySelector('input[formcontrolname="password"]')).not.toBeNull();
  });

  it('has no Google button and no demo account picker', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.google')).toBeNull();
    expect(el.querySelector('.picker')).toBeNull();
  });

  it('shows a clear message when the e-mail address or the password is wrong', fakeAsync(() => {
    component.form.setValue({ email: 'nobody@saintjean.cm', password: 'secret' });
    component.submit();
    expect(component.loading()).toBeTrue();
    http.expectOne('/api/v1/auth/login').flush({ status: 401, message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });
    tick(100);
    fixture.detectChanges();
    expect(component.loading()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.err').textContent).toContain('E-mail address or password is incorrect.');
    flush();
  }));

  it('explains a locked account', fakeAsync(() => {
    component.form.setValue({ email: 'x@saintjean.cm', password: 'secret' });
    component.submit();
    http.expectOne('/api/v1/auth/login').flush({ status: 423 }, { status: 423, statusText: 'Locked' });
    expect(component.errorKey()).toBe('login.error.locked');
    flush();
  }));

  it('sends jury members to the mobile app', fakeAsync(() => {
    component.form.setValue({ email: 's.fotso@saintjean.cm', password: 'secret' });
    component.submit();
    http
      .expectOne('/api/v1/auth/login')
      .flush({ message: 'Use the mobile application', details: ['WRONG_CLIENT'] }, { status: 403, statusText: 'Forbidden' });
    tick(100);
    expect(component.errorKey()).toBe('login.error.mobileOnly');
    expect(sessionStorage.getItem('deliberation.token')).toBeNull();
    flush();
  }));

  it('opens the session of an office role', fakeAsync(() => {
    component.form.setValue({ email: 'admin@demo.local', password: 'Demo@2026' });
    component.submit();
    http.expectOne('/api/v1/auth/login').flush(backendLogin(['ADMIN']));
    tick(100);
    expect(sessionStorage.getItem('deliberation.token')).not.toBeNull();
    expect(component.done()).toBeTrue();
    flush();
  }));

  it('asks for a reset link by e-mail', fakeAsync(() => {
    component.form.controls.email.setValue('r.tchinda@saintjean.cm');
    component.openForgot();
    expect(component.view()).toBe('forgot');
    expect(component.resetForm.controls.email.value).toBe('r.tchinda@saintjean.cm');
    component.sendReset();
    http.expectOne('/api/v1/auth/password-reset-requests').flush(null, { status: 204, statusText: 'No Content' });
    tick(100);
    expect(component.resetSent()).toBeTrue();
    expect(component.resendIn()).toBe(30);
    discardPeriodicTasks();
  }));

  it('makes a new account change its temporary password first', fakeAsync(() => {
    component.form.setValue({ email: 'm.owona@saintjean.cm', password: 'temporary' });
    component.submit();
    http.expectOne('/api/v1/auth/login').flush(backendLogin(['GESTIONNAIRE'], true));
    tick(100);
    expect(component.view()).toBe('change');
    expect(sessionStorage.getItem('deliberation.token')).toBeNull();

    component.changeForm.setValue({ newPassword: 'short', confirm: 'short' });
    component.saveNewPassword();
    expect(component.loading()).toBeFalse();
    // Long enough but without a capital letter and a digit: the backend would refuse it.
    component.changeForm.setValue({ newPassword: 'a-long-password', confirm: 'a-long-password' });
    component.saveNewPassword();
    expect(component.loading()).toBeFalse();

    component.changeForm.setValue({ newPassword: 'A-long-passw0rd', confirm: 'A-long-passw0rd' });
    component.saveNewPassword();
    const req = http.expectOne('/api/v1/me/password');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ currentPassword: 'temporary', newPassword: 'A-long-passw0rd' });
    // The server revokes the sign-in token and answers with a new one, which the app keeps.
    req.flush({ accessToken: 'jwt-new', tokenType: 'Bearer', expiresInSeconds: 7200, idleTimeoutSeconds: 1800 });
    tick(100);
    expect(sessionStorage.getItem('deliberation.token')).toBe('jwt-new');
    expect(component.done()).toBeTrue();
    flush();
  }));

  it('switches the page to French', () => {
    TestBed.inject(I18nService).use('fr');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Connexion');
  });
});

/** The link of the "forgot password" e-mail: /reset-password?token=... */
describe('LoginComponent, reset link', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'abc123' }) } } }
      ]
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.clear();
    TestBed.inject(I18nService).use('en');
  });

  it('opens the new-password form when the address carries a token', () => {
    expect(component.view()).toBe('reset');
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('input[formcontrolname="newPassword"]')).not.toBeNull();
    expect(el.querySelector('.view h2')?.textContent).toContain('Choose a new password');
  });

  it('sends the token with the new password, then offers to sign in (no session is opened)', fakeAsync(() => {
    component.changeForm.setValue({ newPassword: 'Newpassword1', confirm: 'Newpassword1' });
    component.saveNewPassword();

    const req = http.expectOne('/api/v1/auth/password-reset-confirmations');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'abc123', newPassword: 'Newpassword1' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    tick(100);
    fixture.detectChanges();

    expect(component.done()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.success h2').textContent).toContain('Password updated');
    expect(sessionStorage.length).toBe(0);
    flush();
  }));

  it('does not send anything when the two passwords differ', () => {
    component.changeForm.setValue({ newPassword: 'Newpassword1', confirm: 'Other password 2' });
    component.saveNewPassword();
    http.expectNone('/api/v1/auth/password-reset-confirmations');
  });

  it('says the link is no longer valid and offers a new one', fakeAsync(() => {
    component.changeForm.setValue({ newPassword: 'Newpassword1', confirm: 'Newpassword1' });
    component.saveNewPassword();
    http
      .expectOne('/api/v1/auth/password-reset-confirmations')
      .flush({ status: 400, message: 'invalid', details: ['INVALID_RESET_TOKEN'] }, { status: 400, statusText: 'Bad Request' });
    tick(100);
    fixture.detectChanges();

    expect(component.errorKey()).toBe('login.resetPwd.invalid');
    expect(component.linkInvalid()).toBeTrue();

    component.requestNewLink();
    expect(component.view()).toBe('forgot');
    flush();
  }));

  it('a password refused by the server keeps the link usable', fakeAsync(() => {
    component.changeForm.setValue({ newPassword: 'Newpassword1', confirm: 'Newpassword1' });
    component.saveNewPassword();
    http
      .expectOne('/api/v1/auth/password-reset-confirmations')
      .flush({ status: 400, message: 'Password too weak' }, { status: 400, statusText: 'Bad Request' });
    tick(100);

    expect(component.errorKey()).toBe('login.resetPwd.weak');
    expect(component.linkInvalid()).toBeFalse();
    flush();
  }));
});
