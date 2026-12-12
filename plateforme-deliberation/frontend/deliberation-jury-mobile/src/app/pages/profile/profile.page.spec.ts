import type { PasswordChangeResult } from '../../core/api/auth.api';
import { Injectable } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { Observable, delay, of } from 'rxjs';

import { ProfileApi } from '../../core/api/profile.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { MockProfileApi } from '../../core/mocks/mock-profile.api';
import { JuryProfile } from '../../core/models/profile.model';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { ProfilePage } from './profile.page';

/** Stand-in for GET /api/v1/me, only used by this test. */
@Injectable()
class FakeProfileApi extends ProfileApi {
  private readonly mock = new MockProfileApi();

  me(email: string): Observable<JuryProfile> {
    return of({ email, firstName: 'Pauline', lastName: 'Nkoulou', roles: ['PRESIDENT' as const], school: 'Saint Jean Ingénieur' }).pipe(delay(80));
  }

  changePassword(current: string, next: string): Observable<PasswordChangeResult> {
    return this.mock.changePassword(current, next);
  }

  update(firstName: string, lastName: string): Observable<JuryProfile> {
    return of({ email: 'p.nkoulou@saintjean.cm', firstName, lastName, roles: ['PRESIDENT' as const], school: 'Saint Jean Ingénieur' });
  }
}

describe('ProfilePage', () => {
  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    new TokenStorageService().save('t', 'p.nkoulou@saintjean.cm', ['PRESIDENT'], 'Pauline Nkoulou');
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [provideIonicAngular(), provideRouter([]), { provide: ProfileApi, useClass: FakeProfileApi }]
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

  it('offers no e-mail field, no activity and no trusted devices (nothing invented)', fakeAsync(() => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    tick(200);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(page.detailsForm.contains('email')).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('My activity');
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
