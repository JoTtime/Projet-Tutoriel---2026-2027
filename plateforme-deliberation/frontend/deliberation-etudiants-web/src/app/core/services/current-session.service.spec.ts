import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { DeliberationApi } from '../api/deliberation.api';
import { AcademicYear } from '../models/academic-year.model';
import { DeliberationSession } from '../models/deliberation.model';
import { MySchool } from '../models/school.model';
import { AuthService } from './auth.service';
import { CurrentSessionService } from './current-session.service';
import { SchoolContextService } from './school-context.service';
import { SelectedYearService } from './selected-year.service';

const YEAR: AcademicYear = {
  id: 10,
  label: '2025-2026',
  start: '2025-10-01',
  end: '2026-07-31',
  status: 'OUVERTE',
  semesters: []
};

const SCHOOL_A: MySchool = { id: 1, code: 'ENG', label: 'Engineering School', color: 'BLUE', logo: null, active: true };
const SCHOOL_B: MySchool = { id: 2, code: 'BIZ', label: 'Business School', color: 'GREEN', logo: null, active: true };

const SESSIONS: DeliberationSession[] = [
  {
    id: 1,
    academicYearId: 10,
    academicYearLabel: '2025-2026',
    schoolCode: 'ENG',
    cycleId: 10,
    cycleCode: 'ING',
    cycleLabel: 'Engineering',
    programmeId: 20,
    programmeLabel: 'Software',
    specialisationLabel: null,
    classId: 101,
    classLabel: 'ING1-SE',
    level: 1,
    status: 'CLOTUREE',
    rule: null,
    chair: null,
    members: [],
    createdBy: 'Admin',
    createdAt: '2026-06-01T09:00:00Z'
  },
  {
    id: 2,
    academicYearId: 10,
    academicYearLabel: '2025-2026',
    schoolCode: 'ENG',
    cycleId: 10,
    cycleCode: 'ING',
    cycleLabel: 'Engineering',
    programmeId: 20,
    programmeLabel: 'Software',
    specialisationLabel: null,
    classId: 102,
    classLabel: 'ING2-SE',
    level: 2,
    status: 'OUVERTE',
    rule: null,
    chair: null,
    members: [],
    createdBy: 'Admin',
    createdAt: '2026-06-15T09:00:00Z'
  },
  {
    id: 3,
    academicYearId: 10,
    academicYearLabel: '2025-2026',
    schoolCode: 'BIZ',
    cycleId: 11,
    cycleCode: 'LIC',
    cycleLabel: 'Licence',
    programmeId: 21,
    programmeLabel: 'Management',
    specialisationLabel: null,
    classId: 201,
    classLabel: 'LIC1-MGT',
    level: 1,
    status: 'OUVERTE',
    rule: null,
    chair: null,
    members: [],
    createdBy: 'Admin',
    createdAt: '2026-06-12T09:00:00Z'
  }
];

describe('CurrentSessionService', () => {
  let service: CurrentSessionService;
  let currentSchool = signal<MySchool | null>(SCHOOL_A);
  let selectedYear = signal<AcademicYear | null>(YEAR);
  let api: jasmine.SpyObj<DeliberationApi>;

  beforeEach(() => {
    localStorage.clear();
    currentSchool = signal<MySchool | null>(SCHOOL_A);
    selectedYear = signal<AcademicYear | null>(YEAR);
    api = jasmine.createSpyObj('DeliberationApi', ['list']);
    api.list.and.returnValue(of(SESSIONS));

    TestBed.configureTestingModule({
      providers: [
        { provide: DeliberationApi, useValue: api },
        { provide: AuthService, useValue: { hasStoredSession: () => true, can: () => true } },
        { provide: SelectedYearService, useValue: { selected: selectedYear.asReadonly() } },
        { provide: SchoolContextService, useValue: { currentSchool: currentSchool.asReadonly() } }
      ]
    });

    service = TestBed.inject(CurrentSessionService);
    TestBed.flushEffects();
  });

  afterEach(() => localStorage.clear());

  it('filters sessions by active school and prefers the open deliberation', () => {
    expect(api.list).toHaveBeenCalledWith(10);
    expect(service.sessions().map((s) => s.id)).toEqual([1, 2]);
    expect(service.selected()?.id).toBe(2);
    expect(service.tagOf(service.selected()!)).toBe('I2');
  });

  it('remembers the selected session per school and switches cleanly with the school', () => {
    service.select(1);
    expect(service.selected()?.id).toBe(1);

    currentSchool.set(SCHOOL_B);
    TestBed.flushEffects();
    expect(service.sessions().map((s) => s.id)).toEqual([3]);
    expect(service.selected()?.id).toBe(3);

    currentSchool.set(SCHOOL_A);
    TestBed.flushEffects();
    expect(service.selected()?.id).toBe(1);
    expect(service.recentSessions()[0]?.id).toBe(1);
  });
});
