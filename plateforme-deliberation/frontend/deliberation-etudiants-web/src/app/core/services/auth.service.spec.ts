import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { NAV_ITEMS } from '../../layout/nav-items';
import { Permission } from '../models/permission.model';
import { AuthService, HomeKind } from './auth.service';
import { SelectedYearService } from './selected-year.service';
import { TokenStorageService } from './token-storage.service';

/** The menus and the dashboard follow the permissions received at sign-in, never the name of a role (PB-63). */
describe('AuthService: what a person sees', () => {
  let auth: AuthService;
  let storage: TokenStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    storage = TestBed.inject(TokenStorageService);
  });

  afterEach(() => storage.clear());

  function signedInWith(...permissions: Permission[]): void {
    storage.save({ token: 't', email: 'p@test.local', roles: ['ANY_NAME'], roleLabel: 'Any name', permissions });
  }

  const pages = () => NAV_ITEMS.filter((item) => !item.permissions || auth.can(item.permissions)).map((item) => item.path);

  // The permissions the server gives to the default web roles: each keeps the pages it had before, plus the Roles page for the administrator.
  const defaults: { name: string; permissions: Permission[]; home: HomeKind; pages: string[] }[] = [
    {
      name: 'administrator',
      permissions: ['EXECUTE_REOPENING', 'MANAGE_REFERENCE_DATA', 'MANAGE_ROLES', 'MANAGE_RULES', 'MANAGE_USERS', 'VIEW_STATISTICS'],
      home: 'administration',
      pages: ['/', '/administration/users', '/administration/roles', '/administration/academic-years', '/administration/programmes', '/administration/passing-rules', '/reports']
    },
    {
      name: 'academic officer',
      permissions: ['CORRECT_MARK', 'ENTER_RESIT', 'GENERATE_PV', 'IMPORT_MARKS', 'OPEN_DELIBERATION', 'RUN_PRE_DELIBERATION', 'VIEW_ARCHIVES', 'VIEW_STATISTICS', 'VIEW_STUDENT_FILE'],
      home: 'academic',
      pages: ['/', '/academic', '/academic/grade-import', '/resits', '/deliberation', '/reports']
    },
    { name: 'auditor', permissions: ['VIEW_ARCHIVES', 'VIEW_AUDIT', 'VIEW_STATISTICS', 'VIEW_STUDENT_FILE'], home: 'audit', pages: ['/', '/reports', '/audit'] }
  ];

  for (const role of defaults) {
    it(`gives the ${role.name} the dashboard and pages of its permissions`, () => {
      signedInWith(...role.permissions);
      expect(auth.getHome()).toBe(role.home);
      expect(pages()).toEqual(role.pages);
    });
  }

  it('gives a role created by a school only the pages of its permissions', () => {
    signedInWith('MANAGE_RULES');
    expect(auth.getHome()).toBe('basic');
    expect(pages()).toEqual(['/', '/administration/passing-rules']);
  });

  it('shows the deliberation dashboard only to who may open the deliberations: its buttons lead there', () => {
    signedInWith('IMPORT_MARKS', 'GENERATE_PV');
    expect(auth.getHome()).toBe('basic');
    signedInWith('IMPORT_MARKS', 'VIEW_AUDIT');
    expect(auth.getHome()).toBe('audit');
    signedInWith('IMPORT_MARKS', 'RUN_PRE_DELIBERATION');
    expect(auth.getHome()).toBe('academic');
  });

  it('asks to sign in again when the session was saved before the permissions existed', () => {
    signedInWith('MANAGE_USERS');
    sessionStorage.removeItem('deliberation.permissions');
    expect(auth.isAuthenticated()).toBeFalse();
  });

  it('does not ask for the academic years without the permission to read them', () => {
    signedInWith('MANAGE_RULES');
    const years = TestBed.inject(SelectedYearService);
    years.load();
    TestBed.inject(HttpTestingController).expectNone('/api/v1/academic-years');
    expect(years.years()).toEqual([]);
  });
});
