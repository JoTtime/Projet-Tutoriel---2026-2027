import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { DeliberationApi } from '../../../core/api/deliberation.api';
import { AcademicYear } from '../../../core/models/academic-year.model';
import { CohortOption, DeliberationSession, EligibleJuryUser } from '../../../core/models/deliberation.model';
import { AuthService } from '../../../core/services/auth.service';
import { SelectedYearService } from '../../../core/services/selected-year.service';
import { DeliberationHomeComponent } from './deliberation-home.component';

const OPEN_YEAR: AcademicYear = {
  id: 10,
  label: '2026-2027',
  start: '2026-10-01',
  end: '2027-07-31',
  status: 'OUVERTE',
  semesters: []
};

const COHORT: CohortOption = {
  classId: 40,
  classLabel: 'ING1-GL',
  schoolCode: 'SJI',
  cycleId: 20,
  cycleCode: 'INGENIEUR',
  cycleLabel: 'Ingénieur',
  programmeId: 30,
  programmeLabel: 'Génie Logiciel',
  specialisationLabel: null,
  level: 1,
  sessionId: null,
  sessionStatus: null,
  activeRule: { id: 50, code: 'ING_N1_N2', version: 2, label: 'Annual credits >= 45' }
};

const JURY: EligibleJuryUser[] = [
  { id: 101, firstName: 'Paul', lastName: 'Président', email: 'p@sji.org', roles: ['PRESIDENT'], canChair: true },
  { id: 102, firstName: 'Judith', lastName: 'Jury', email: 'j@sji.org', roles: ['JURY'], canChair: false }
];

const SESSION: DeliberationSession = {
  id: 9,
  academicYearId: 10,
  academicYearLabel: '2026-2027',
  schoolCode: 'SJI',
  cycleId: 20,
  cycleCode: 'INGENIEUR',
  cycleLabel: 'Ingénieur',
  programmeId: 30,
  programmeLabel: 'Génie Logiciel',
  specialisationLabel: null,
  classId: 40,
  classLabel: 'ING1-GL',
  level: 1,
  status: 'OUVERTE',
  rule: COHORT.activeRule,
  chair: { userId: 101, firstName: 'Paul', lastName: 'Président', email: 'p@sji.org', role: 'PRESIDENT', appointedAt: '2026-12-30T09:00:00Z' },
  members: [{ userId: 102, firstName: 'Judith', lastName: 'Jury', email: 'j@sji.org', role: 'MEMBRE', appointedAt: '2026-12-30T09:00:00Z' }],
  createdBy: 'Gaëlle',
  createdAt: '2026-12-30T09:00:00Z'
};

describe('DeliberationHomeComponent', () => {
  let component: DeliberationHomeComponent;
  let fixture: ComponentFixture<DeliberationHomeComponent>;
  let api: jasmine.SpyObj<DeliberationApi>;

  beforeEach(async () => {
    api = jasmine.createSpyObj('DeliberationApi', ['list', 'get', 'history', 'cohorts', 'eligibleJury', 'openSession', 'updateJury']);
    api.list.and.returnValue(of([]));
    api.cohorts.and.returnValue(of([COHORT]));
    api.eligibleJury.and.returnValue(of(JURY));
    api.openSession.and.returnValue(of(SESSION));
    api.history.and.returnValue(of([]));

    const auth = {
      can: () => true
    };
    const yearContext = {
      years: signal([OPEN_YEAR]),
      selected: signal(OPEN_YEAR),
      load: jasmine.createSpy('load')
    };

    await TestBed.configureTestingModule({
      imports: [DeliberationHomeComponent],
      providers: [
        provideRouter([]),
        { provide: DeliberationApi, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: SelectedYearService, useValue: yearContext }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DeliberationHomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads sessions for the selected academic year', () => {
    expect(api.list).toHaveBeenCalledWith(10);
    expect(component.canOpenForSelectedYear()).toBeTrue();
  });

  it('removes a user from selected members when chosen as chair', () => {
    component.toggleMember(101);
    expect(component.memberIds()).toContain(101);
    component.onChairChange(101);
    expect(component.memberIds()).not.toContain(101);
  });

  it('opens a session with valid cohort, chair and member', () => {
    component.openCreateDialog();
    component.onCohortChange(40);
    component.onChairChange(101);
    component.toggleMember(102);
    component.submitOpenSession();

    expect(api.eligibleJury).toHaveBeenCalledWith(40);
    expect(api.openSession).toHaveBeenCalledWith({
      academicYearId: 10,
      classId: 40,
      chairId: 101,
      memberIds: [102],
      reason: ''
    });
    expect(component.sessions().length).toBe(1);
    expect(component.openDialog()).toBeFalse();
  });

  it('filters sessions by search query and status, and paginates with selectable page size', () => {
    const many: DeliberationSession[] = Array.from({ length: 14 }, (_, idx) => ({
      ...SESSION,
      id: idx + 1,
      classLabel: `COH-${idx + 1}`,
      status: idx < 2 ? 'CLOTUREE' : 'OUVERTE'
    }));
    component.sessions.set(many);
    fixture.detectChanges();

    expect(component.pagedSessions().length).toBe(10);
    expect(component.totalPages()).toBe(2);

    component.goToPage(1);
    expect(component.pagedSessions().length).toBe(4);

    component.setPageSize('25');
    expect(component.pagedSessions().length).toBe(14);
    expect(component.totalPages()).toBe(1);

    component.onStatusFilterChange('CLOTUREE');
    expect(component.filteredSessions().length).toBe(2);

    component.onSearchChange('COH-2');
    expect(component.filteredSessions().map((s) => s.id)).toEqual([2]);
  });
});
