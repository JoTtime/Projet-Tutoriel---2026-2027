import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { I18nService } from '../../core/i18n/i18n.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { MainLayoutComponent } from './main-layout.component';

describe('MainLayoutComponent', () => {
  let fixture: ComponentFixture<MainLayoutComponent>;

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    new TokenStorageService().save({
      token: 't',
      email: 'd.essomba@saintjean.cm',
      fullName: 'Daniel Essomba',
      roles: ['ADMIN'],
      roleLabel: 'Administrateur',
      permissions: ['MANAGE_USERS', 'MANAGE_ROLES', 'MANAGE_REFERENCE_DATA', 'MANAGE_RULES', 'VIEW_STATISTICS']
    });
    await TestBed.configureTestingModule({
      imports: [MainLayoutComponent],
      providers: [provideRouter([]), provideHttpClient()]
    }).compileComponents();

    fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.clear();
    TestBed.inject(I18nService).use('en');
    localStorage.removeItem('delibero.lang');
  });

  it('shows no jury entry in the web menu (D10)', () => {
    const labels = fixture.componentInstance.items.map((i) => i.label);
    expect(labels).toContain('nav.users');
    expect(labels.some((l) => l.toLowerCase().includes('jury'))).toBeFalse();
  });

  it('switches the language from the avatar menu and remembers it', () => {
    const el: HTMLElement = fixture.nativeElement;
    (el.querySelector('.av') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.out')?.textContent).toContain('Sign out');
    const french = Array.from(el.querySelectorAll<HTMLButtonElement>('.lang button')).find((b) => b.textContent?.includes('Français'))!;
    french.click();
    fixture.detectChanges();
    expect(el.querySelector('.out')?.textContent).toContain('Se déconnecter');
    expect(localStorage.getItem('delibero.lang')).toBe('fr');
  });
});
