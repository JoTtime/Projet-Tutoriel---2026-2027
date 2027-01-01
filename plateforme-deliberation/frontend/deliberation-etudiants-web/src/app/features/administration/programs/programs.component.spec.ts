import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AcademicStructureApi } from '../../../core/api/academic-structure.api';
import { AcademicStructure } from '../../../core/models/academic-structure.model';
import { MySchool } from '../../../core/models/school.model';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { ProgramsComponent } from './programs.component';

const SCHOOL_A: MySchool = { id: 1, code: 'SJI', label: 'Engineering School', color: 'BLUE', logo: null, active: true };
const SCHOOL_B: MySchool = { id: 2, code: 'SJM', label: 'Management School', color: 'RED', logo: null, active: true };

const STRUCTURE: AcademicStructure = {
  schools: [{ id: 1, code: 'SJI', label: 'Saint Jean Ingénieur' }],
  cycles: [{ id: 10, schoolId: 1, schoolCode: 'SJI', code: 'INGENIEUR', label: 'Ingénieur' }],
  programmes: [{ id: 20, schoolId: 1, schoolCode: 'SJI', label: 'Software Engineering' }],
  specialisations: [],
  levels: [
    { id: 40, schoolId: 1, schoolCode: 'SJI', number: 1, label: 'Level 1' },
    { id: 41, schoolId: 1, schoolCode: 'SJI', number: 2, label: 'Level 2' }
  ],
  cohorts: [
    {
      id: 30,
      label: 'ING1-SE',
      schoolCode: 'SJI',
      cycleId: 10,
      cycleCode: 'INGENIEUR',
      cycleLabel: 'Ingénieur',
      programmeId: 20,
      programmeLabel: 'Software Engineering',
      specialisationId: null,
      specialisationLabel: null,
      level: 1
    }
  ]
};

describe('ProgramsComponent', () => {
  let component: ProgramsComponent;
  let fixture: ComponentFixture<ProgramsComponent>;
  let api: jasmine.SpyObj<AcademicStructureApi>;
  let currentSchool: WritableSignal<MySchool | null>;
  let schoolsList: WritableSignal<MySchool[]>;
  let selectSchoolSpy: jasmine.Spy;

  beforeEach(async () => {
    api = jasmine.createSpyObj('AcademicStructureApi', [
      'getStructure',
      'createCycle',
      'updateCycle',
      'deleteCycle',
      'createProgramme',
      'updateProgramme',
      'deleteProgramme',
      'createSpecialisation',
      'updateSpecialisation',
      'deleteSpecialisation',
      'createLevel',
      'updateLevel',
      'deleteLevel',
      'createCohort',
      'updateCohort',
      'deleteCohort'
    ]);
    api.getStructure.and.returnValue(of(STRUCTURE));
    api.createCycle.and.returnValue(of({ id: 11, schoolId: 1, schoolCode: 'SJI', code: 'MASTER', label: 'Master' }));
    api.updateCycle.and.returnValue(of({ id: 10, schoolId: 1, schoolCode: 'SJI', code: 'INGENIEUR', label: 'Engineering' }));
    api.deleteCycle.and.returnValue(of(undefined));
    api.createLevel.and.returnValue(of({ id: 42, schoolId: 1, schoolCode: 'SJI', number: 3, label: 'Level 3' }));
    api.updateLevel.and.returnValue(of({ id: 40, schoolId: 1, schoolCode: 'SJI', number: 1, label: 'Year 1' }));
    api.deleteLevel.and.returnValue(of(undefined));
    api.createCohort.and.returnValue(of({ ...STRUCTURE.cohorts[0], id: 31, label: 'ING2-SE', level: 2 }));
    api.updateCohort.and.returnValue(of({ ...STRUCTURE.cohorts[0], label: 'ING1-CS' }));
    api.deleteCohort.and.returnValue(of(undefined));

    currentSchool = signal<MySchool | null>(SCHOOL_A);
    schoolsList = signal<MySchool[]>([SCHOOL_A, SCHOOL_B]);
    selectSchoolSpy = jasmine.createSpy('select').and.callFake((id: number) => {
      const hit = schoolsList().find((s) => s.id === id) ?? null;
      if (hit) {
        currentSchool.set(hit);
      }
    });

    await TestBed.configureTestingModule({
      imports: [ProgramsComponent],
      providers: [
        provideRouter([]),
        { provide: AcademicStructureApi, useValue: api },
        {
          provide: SchoolContextService,
          useValue: {
            schools: schoolsList.asReadonly(),
            currentSchool: currentSchool.asReadonly(),
            select: selectSchoolSpy
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProgramsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads only the active school structure including levels', () => {
    expect(api.getStructure).toHaveBeenCalledWith('SJI');
    expect(component.activeSchool()?.code).toBe('SJI');
    expect(component.levels().length).toBe(2);
    expect(component.cohorts().length).toBe(1);
  });

  it('reloads the academic structure when switching schools', () => {
    const structureB: AcademicStructure = {
      schools: [{ id: 2, code: 'SJM', label: 'Management School' }],
      cycles: [],
      programmes: [],
      specialisations: [],
      levels: [],
      cohorts: []
    };
    api.getStructure.and.returnValue(of(structureB));
    currentSchool.set(SCHOOL_B);
    fixture.detectChanges();

    expect(api.getStructure).toHaveBeenCalledWith('SJM');
    expect(component.activeSchool()?.code).toBe('SJM');
  });

  it('switches school from the on-page school selector and filters/paginates cohorts', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.school-pill').length).toBe(2);
    expect(el.querySelectorAll('.tile').length).toBe(4);

    component.selectSchool(2);
    expect(selectSchoolSpy).toHaveBeenCalledWith(2);

    component.onCohortSearch('SE');
    expect(component.filteredCohorts().length).toBe(1);
    component.onCohortSearch('nothing-matches');
    expect(component.filteredCohorts().length).toBe(0);
    component.onCohortSearch('');
    component.setPageSize('25');
    expect(component.pageSize()).toBe(25);
  });

  it('creates, renames and deletes a cycle', () => {
    component.openCreateCycle();
    component.cycleLabel.set('Master');
    component.submitCycle();
    expect(api.createCycle).toHaveBeenCalledWith(1, 'Master');

    component.openEditCycle(STRUCTURE.cycles[0]);
    component.cycleLabel.set('Engineering');
    component.submitCycle();
    expect(api.updateCycle).toHaveBeenCalledWith(10, 'Engineering');

    component.askDelete('cycle', 10, 'Ingénieur');
    component.confirmDelete();
    expect(api.deleteCycle).toHaveBeenCalledWith(10);
  });

  it('creates, updates and deletes a level', () => {
    component.openCreateLevel();
    component.submitLevel();
    expect(api.createLevel).toHaveBeenCalledWith(1, 3, 'Level 3');

    component.openEditLevel(STRUCTURE.levels[0]);
    component.levelLabel.set('Year 1');
    component.submitLevel();
    expect(api.updateLevel).toHaveBeenCalledWith(40, 1, 'Year 1');

    component.askDelete('level', 40, 'Level 1');
    component.confirmDelete();
    expect(api.deleteLevel).toHaveBeenCalledWith(40);
  });

  it('creates, updates and deletes a cohort', () => {
    component.openCreateCohort();
    component.cohortLabel.set('ING2-SE');
    component.cohortLevel.set(2);
    component.submitCohort();
    expect(api.createCohort).toHaveBeenCalled();

    component.openEditCohort(STRUCTURE.cohorts[0]);
    component.cohortLabel.set('ING1-CS');
    component.submitCohort();
    expect(api.updateCohort).toHaveBeenCalledWith(30, {
      label: 'ING1-CS',
      cycleId: 10,
      programmeId: 20,
      specialisationId: null,
      level: 1
    });

    component.askDelete('cohort', 30, 'ING1-SE');
    component.confirmDelete();
    expect(api.deleteCohort).toHaveBeenCalledWith(30);
  });
});
