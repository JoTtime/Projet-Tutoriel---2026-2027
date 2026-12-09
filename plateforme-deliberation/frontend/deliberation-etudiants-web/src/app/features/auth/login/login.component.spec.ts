import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { I18nService } from '../../../core/i18n/i18n.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideRouter([]), provideHttpClient()]
    }).compileComponents();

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

  it('shows a clear message when the e-mail address is unknown', fakeAsync(() => {
    component.form.setValue({ email: 'nobody@saintjean.cm', password: 'secret' });
    component.submit();
    expect(component.loading()).toBeTrue();
    tick(800);
    fixture.detectChanges();
    expect(component.loading()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.err').textContent).toContain('E-mail address or password is incorrect.');
  }));

  it('sends jury members to the mobile app', fakeAsync(() => {
    component.form.setValue({ email: 's.fotso@saintjean.cm', password: 'secret' });
    component.submit();
    tick(800);
    expect(component.errorKey()).toBe('login.error.mobileOnly');
    expect(sessionStorage.getItem('deliberation.token')).toBeNull();
  }));

  it('asks for a reset link by e-mail', fakeAsync(() => {
    component.form.controls.email.setValue('r.tchinda@saintjean.cm');
    component.openForgot();
    expect(component.view()).toBe('forgot');
    expect(component.resetForm.controls.email.value).toBe('r.tchinda@saintjean.cm');
    component.sendReset();
    tick(700);
    expect(component.resetSent()).toBeTrue();
    expect(component.resendIn()).toBe(30);
    discardPeriodicTasks();
  }));

  it('makes a new account change its temporary password first', fakeAsync(() => {
    component.form.setValue({ email: 'm.owona@saintjean.cm', password: 'temporary' });
    component.submit();
    tick(800);
    expect(component.view()).toBe('change');
    expect(sessionStorage.getItem('deliberation.token')).toBeNull();
    component.changeForm.setValue({ newPassword: 'short', confirm: 'short' });
    component.saveNewPassword();
    expect(component.loading()).toBeFalse();
    component.changeForm.setValue({ newPassword: 'a-long-password', confirm: 'a-long-password' });
    component.saveNewPassword();
    tick(600);
    expect(sessionStorage.getItem('deliberation.token')).not.toBeNull();
    expect(component.done()).toBeTrue();
    flush();
  }));

  it('switches the page to French', () => {
    TestBed.inject(I18nService).use('fr');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Connexion');
  });
});
