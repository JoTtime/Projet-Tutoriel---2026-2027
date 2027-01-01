import { WritableSignal, computed, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { I18nService } from '../../core/i18n/i18n.service';
import { MySchool } from '../../core/models/school.model';
import { SchoolContextService } from '../../core/services/school-context.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { MainLayoutComponent } from './main-layout.component';

const SCHOOL_A: MySchool = { id: 1, code: 'ENG', label: 'Engineering School', color: 'BLUE', logo: null, active: true };
const SCHOOL_B: MySchool = { id: 2, code: 'BIZ', label: 'Business School', color: 'GREEN', logo: null, active: true };

describe('MainLayoutComponent', () => {
  let fixture: ComponentFixture<MainLayoutComponent>;
  let schools: WritableSignal<MySchool[]>;
  let currentSchool: WritableSignal<MySchool | null>;
  let selectSpy: jasmine.Spy;

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    schools = signal<MySchool[]>([SCHOOL_A]);
    currentSchool = signal<MySchool | null>(SCHOOL_A);
    selectSpy = jasmine.createSpy('select').and.callFake((id: number) => {
      const found = schools().find((s) => s.id === id) ?? null;
      if (found) {
        currentSchool.set(found);
      }
    });
    new TokenStorageService().save({
      token: 't',
      email: 'd.essomba@university.edu',
      fullName: 'Daniel Essomba',
      roles: ['ADMIN'],
      roleLabel: 'Administrateur',
      permissions: ['MANAGE_USERS', 'MANAGE_ROLES', 'MANAGE_REFERENCE_DATA', 'MANAGE_RULES', 'VIEW_STATISTICS']
    });
    await TestBed.configureTestingModule({
      imports: [MainLayoutComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: SchoolContextService,
          useValue: {
            schools: schools.asReadonly(),
            currentSchool: currentSchool.asReadonly(),
            hasMultiple: computed(() => schools().length > 1),
            everySchool: signal(true).asReadonly(),
            select: selectSpy,
            load: jasmine.createSpy('load'),
            clear: jasmine.createSpy('clear')
          }
        }
      ]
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

  it('shows a plain badge for one school and a switcher when several schools exist', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('span.school-tag')?.textContent).toContain('Engineering School');
    expect(el.querySelector('button.school-btn')).toBeNull();

    schools.set([SCHOOL_A, SCHOOL_B]);
    fixture.detectChanges();
    const btn = el.querySelector<HTMLButtonElement>('button.school-btn')!;
    expect(btn).not.toBeNull();
    btn.click();
    fixture.detectChanges();

    const options = Array.from(el.querySelectorAll<HTMLButtonElement>('.pop.schools button[role="menuitemradio"]'));
    expect(options.length).toBe(2);
    options[1].click();
    expect(selectSpy).toHaveBeenCalledWith(2);
  });

  it('keeps the collapsed sidebar overflow visible so hover tooltips are never clipped', () => {
    const el: HTMLElement = fixture.nativeElement;
    const side = el.querySelector<HTMLElement>('nav.side')!;
    fixture.componentInstance.collapsed.set(true);
    fixture.detectChanges();

    expect(side.classList.contains('wide')).toBeFalse();
    expect(getComputedStyle(side).overflowX).toBe('visible');
    const firstTip = side.querySelector('a .tip');
    expect(firstTip?.textContent?.trim().length).toBeGreaterThan(0);
  });
});
