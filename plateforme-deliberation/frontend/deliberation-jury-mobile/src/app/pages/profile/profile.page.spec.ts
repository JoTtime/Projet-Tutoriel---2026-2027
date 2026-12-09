import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { I18nService } from '../../core/i18n/i18n.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { ProfilePage } from './profile.page';

describe('ProfilePage', () => {
  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    new TokenStorageService().save('t', 'p.nkoulou@saintjean.cm', ['PRESIDENT'], 'Pauline Nkoulou');
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [provideIonicAngular(), provideRouter([])]
    }).compileComponents();
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.removeItem('delibero.jury.notifications');
    TestBed.inject(I18nService).use('en');
    localStorage.removeItem('delibero.lang');
  });

  it('shows the identity with the e-mail address and no signature or biometric entry (D15)', fakeAsync(() => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    tick(200);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement;
    expect(page.profile()?.email).toBe('p.nkoulou@saintjean.cm');
    expect(el.querySelector('h1')?.textContent).toContain('Professor');
    expect(el.textContent).not.toContain('signature');
    expect(el.textContent).not.toContain('Biometric');
    fixture.destroy();
  }));

  it('turns the in-app notification dot off and on', fakeAsync(() => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    const center = TestBed.inject(NotificationCenterService);
    expect(center.enabled()).toBeTrue();
    fixture.componentInstance.toggleNotifications();
    expect(center.enabled()).toBeFalse();
    fixture.componentInstance.toggleNotifications();
    expect(center.enabled()).toBeTrue();
    fixture.destroy();
  }));

  it('switches the app to French and remembers it', fakeAsync(() => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    tick(200);
    fixture.componentInstance.setLanguage('fr');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.so')?.textContent).toContain('Se déconnecter');
    expect(localStorage.getItem('delibero.lang')).toBe('fr');
    fixture.destroy();
  }));

  it('checks the new password before sending it', fakeAsync(() => {
    const fixture = TestBed.createComponent(ProfilePage);
    const page = fixture.componentInstance;
    page.passwordForm.setValue({ current: 'old', next: 'short', confirm: 'short' });
    page.changePassword();
    expect(page.passwordError()).toContain('10 characters');
    page.passwordForm.setValue({ current: 'old', next: 'long-enough-1', confirm: 'long-enough-2' });
    page.changePassword();
    expect(page.passwordError()).toContain('different');
    fixture.destroy();
  }));
});
