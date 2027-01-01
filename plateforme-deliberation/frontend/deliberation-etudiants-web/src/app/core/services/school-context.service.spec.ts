import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { SchoolApi } from '../api/school.api';
import { MySchools } from '../models/school.model';
import { AuthService } from './auth.service';
import { SchoolContextService } from './school-context.service';
import { ThemeService } from './theme.service';

describe('SchoolContextService', () => {
  let service: SchoolContextService;
  let theme: ThemeService;
  let api: jasmine.SpyObj<SchoolApi>;
  let auth: jasmine.SpyObj<AuthService>;

  const sample: MySchools = {
    everySchool: true,
    schools: [
      { id: 1, code: 'ALPHA', label: 'Alpha Institute', active: true, color: 'BLUE', logo: null },
      { id: 2, code: 'BETA', label: 'Beta Faculty', active: true, color: 'GREEN', logo: 'data:image/png;base64,AA==' }
    ]
  };

  beforeEach(() => {
    localStorage.clear();
    api = jasmine.createSpyObj<SchoolApi>('SchoolApi', ['mySchools']);
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['hasStoredSession', 'getEmail']);
    auth.hasStoredSession.and.returnValue(true);
    auth.getEmail.and.returnValue('admin@demo.local');
    api.mySchools.and.returnValue(of(sample));

    TestBed.configureTestingModule({
      providers: [
        { provide: SchoolApi, useValue: api },
        { provide: AuthService, useValue: auth }
      ]
    });

    service = TestBed.inject(SchoolContextService);
    theme = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-brand');
  });

  it('loads the account schools, picks the first active one, and remembers switches per account', () => {
    service.load();
    expect(service.loaded()).toBeTrue();
    expect(service.everySchool()).toBeTrue();
    expect(service.hasMultiple()).toBeTrue();
    expect(service.currentSchool()?.code).toBe('ALPHA');
    expect(theme.color()).toBe('BLUE');

    service.select(2);
    expect(service.currentSchool()?.code).toBe('BETA');
    expect(theme.color()).toBe('GREEN');
    expect(document.documentElement.getAttribute('data-brand')).toBe('green');

    // Reloading restores the remembered choice for this account
    service.load();
    expect(service.currentSchool()?.code).toBe('BETA');
  });

  it('keeps default colours silently when GET /me/schools returns 403 (temporary password)', () => {
    api.mySchools.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    service.load();
    expect(service.loaded()).toBeTrue();
    expect(service.schools()).toEqual([]);
    expect(theme.color()).toBe('BLUE');
    expect(document.documentElement.getAttribute('data-brand')).toBeNull();
  });

  it('clears the context and restores default colour on sign-out', () => {
    service.load();
    service.select(2);
    expect(theme.color()).toBe('GREEN');

    service.clear();
    expect(service.schools()).toEqual([]);
    expect(service.everySchool()).toBeFalse();
    expect(service.currentSchool()).toBeNull();
    expect(theme.color()).toBe('BLUE');
    expect(document.documentElement.getAttribute('data-brand')).toBeNull();
  });
});
