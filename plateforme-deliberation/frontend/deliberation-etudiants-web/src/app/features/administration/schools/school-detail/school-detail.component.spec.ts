import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AcademicStructureApi } from '../../../../core/api/academic-structure.api';
import { SchoolApi } from '../../../../core/api/school.api';
import { UserAdminApi } from '../../../../core/api/user-admin.api';
import { AuthService } from '../../../../core/services/auth.service';
import { SchoolContextService } from '../../../../core/services/school-context.service';
import { SchoolDetailComponent } from './school-detail.component';

describe('SchoolDetailComponent', () => {
  let fixture: ComponentFixture<SchoolDetailComponent>;
  let component: SchoolDetailComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SchoolDetailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => '1' } } }
        },
        {
          provide: SchoolApi,
          useValue: {
            list: () =>
              of([
                {
                  id: 1,
                  code: 'ENG',
                  label: 'Engineering School',
                  active: true,
                  color: 'BLUE',
                  emailDomain: 'eng.university.edu',
                  email: 'contact@university.edu',
                  phone: '+237 600 000 000',
                  address: 'North Campus',
                  logo: null,
                  programmes: 2,
                  cohorts: 1,
                  exclusiveUsers: 1,
                  editable: true,
                  copySummary: null
                }
              ])
          }
        },
        {
          provide: AcademicStructureApi,
          useValue: {
            getStructure: () =>
              of({
                schools: [{ id: 1, code: 'ENG', label: 'Engineering School' }],
                cycles: [{ id: 10, schoolId: 1, schoolCode: 'ENG', code: 'ING', label: 'Engineering' }],
                programmes: [{ id: 20, schoolId: 1, schoolCode: 'ENG', label: 'Software Engineering' }],
                specialisations: [],
                levels: [{ id: 30, schoolId: 1, schoolCode: 'ENG', number: 1, label: 'Level 1' }],
                cohorts: [
                  {
                    id: 40,
                    label: 'ING1-SE',
                    schoolCode: 'ENG',
                    cycleId: 10,
                    cycleCode: 'ING',
                    cycleLabel: 'Engineering',
                    programmeId: 20,
                    programmeLabel: 'Software Engineering',
                    specialisationId: null,
                    specialisationLabel: null,
                    level: 1
                  }
                ]
              })
          }
        },
        {
          provide: UserAdminApi,
          useValue: {
            search: () =>
              of({
                users: [
                  {
                    id: 5,
                    login: 'g.officer',
                    email: 'g@eng.university.edu',
                    firstName: 'Grace',
                    lastName: 'Officer',
                    roles: ['GESTIONNAIRE'],
                    schools: ['ENG'],
                    active: true,
                    lastSignInAt: null,
                    mustChangePassword: false
                  }
                ],
                page: 0,
                totalPages: 1,
                totalElements: 1
              })
          }
        },
        { provide: AuthService, useValue: { can: () => true } },
        { provide: SchoolContextService, useValue: { select: jasmine.createSpy('select') } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SchoolDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads and displays school settings, academic structure, cohorts and accounts', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(component.school()?.code).toBe('ENG');
    expect(text).toContain('Engineering School');
    expect(text).toContain('Software Engineering');
    expect(text).toContain('ING1-SE');
    expect(text).toContain('Grace Officer');
  });
});
