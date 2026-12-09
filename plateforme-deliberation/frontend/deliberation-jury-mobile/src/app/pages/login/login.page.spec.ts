import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { TokenStorageService } from '../../core/services/token-storage.service';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let page: LoginPage;

  beforeEach(async () => {
    sessionStorage.clear();
    localStorage.removeItem('delibero.lang');
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideIonicAngular(), provideRouter([])]
    }).compileComponents();
  });

  afterEach(() => sessionStorage.clear());

  function create(): void {
    fixture = TestBed.createComponent(LoginPage);
    page = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('asks for an e-mail address and a password', fakeAsync(() => {
    create();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('input[type="email"]')).not.toBeNull();
    expect(el.querySelector('#u')?.getAttribute('aria-label')).toBe('E-mail address');
    fixture.destroy();
  }));

  it('shows a clear message for an unknown address', fakeAsync(() => {
    create();
    page.form.setValue({ email: 'nobody@saintjean.cm', password: 'secret' });
    page.submit();
    tick(800);
    fixture.detectChanges();
    expect(page.errorKey()).toBe('login.error.credentials');
    expect(fixture.nativeElement.querySelector('.srv').textContent).toContain('E-mail address or password is incorrect.');
    fixture.destroy();
  }));

  it('sends web roles to the web platform and keeps no session', fakeAsync(() => {
    create();
    page.form.setValue({ email: 'd.essomba@saintjean.cm', password: 'secret' });
    page.submit();
    tick(800);
    expect(page.errorKey()).toBe('login.error.webOnly');
    expect(TestBed.inject(TokenStorageService).getToken()).toBeNull();
    fixture.destroy();
  }));

  it('opens the home screen for a Jury Member and a Jury Chair (D10)', fakeAsync(() => {
    create();
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    page.form.setValue({ email: 's.fotso@saintjean.cm', password: 'secret' });
    page.submit();
    // 700 ms for the answer, then 650 ms for the check of the button before Home opens.
    tick(1400);
    expect(navigate).toHaveBeenCalledWith('/tabs/home', { replaceUrl: true });
    expect(TestBed.inject(TokenStorageService).getRoles()).toEqual(['JURY']);
    page.form.setValue({ email: 'p.nkoulou@saintjean.cm', password: 'secret' });
    page.submit();
    tick(1400);
    expect(TestBed.inject(TokenStorageService).getRoles()).toEqual(['PRESIDENT']);
    fixture.destroy();
  }));

  it('asks for a reset link and makes a new account change its temporary password', fakeAsync(() => {
    create();
    page.form.controls.email.setValue('c.mballa@saintjean.cm');
    page.openForgot();
    page.sendReset();
    tick(700);
    expect(page.resetSent()).toBeTrue();
    page.backToSignIn();
    page.form.setValue({ email: 'c.mballa@saintjean.cm', password: 'temporary' });
    page.submit();
    tick(800);
    expect(page.view()).toBe('change');
    expect(TestBed.inject(TokenStorageService).getToken()).toBeNull();
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    page.changeForm.setValue({ newPassword: 'a-long-password', confirm: 'a-long-password' });
    page.saveNewPassword();
    tick(600);
    expect(TestBed.inject(TokenStorageService).getToken()).not.toBeNull();
    fixture.destroy();
  }));
});
