import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AcademicStructureApi } from '../../../core/api/academic-structure.api';
import { AcademicStructure } from '../../../core/models/academic-structure.model';
import { ThemeService } from '../../../core/services/theme.service';
import { ProgramsComponent } from './programs.component';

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
  ],
  semesters: [
    { id: 50, levelId: 40, schoolId: 1, schoolCode: 'SJI', levelNumber: 1, levelLabel: 'Level 1', rank: 1, number: 1, label: 'S1' },
    { id: 51, levelId: 40, schoolId: 1, schoolCode: 'SJI', levelNumber: 1, levelLabel: 'Level 1', rank: 2, number: 2, label: 'S2' }
  ]
};

describe('ProgramsComponent', () => {
  let component: ProgramsComponent;
  let fixture: ComponentFixture<ProgramsComponent>;
  let api: jasmine.SpyObj<AcademicStructureApi>;

  beforeEach(async () => {
    api = jasmine.createSpyObj('AcademicStructureApi', [
      'getStructure',
      'createCycle',
      'updateCycle',
      'deleteCycle',
      'updateCurriculumSemester',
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
    api.createLevel.and.returnValue(of({ id: 42, schoolId: 1, schoolCode: 'SJI', number: 3, label: 'Level 3' }));
    api.updateLevel.and.returnValue(of({ id: 40, schoolId: 1, schoolCode: 'SJI', number: 1, label: 'Year 1' }));
    api.deleteLevel.and.returnValue(of(undefined));
    api.createCohort.and.returnValue(of({ ...STRUCTURE.cohorts[0], id: 31, label: 'ING2-SE', level: 2 }));
    api.updateCohort.and.returnValue(of({ ...STRUCTURE.cohorts[0], label: 'ING1-CS' }));
    api.deleteCohort.and.returnValue(of(undefined));
    api.createCycle.and.returnValue(of({ id: 11, schoolId: 1, schoolCode: 'SJI', code: 'LICENCE', label: 'Bachelor' }));
    api.updateCycle.and.returnValue(of({ id: 10, schoolId: 1, schoolCode: 'SJI', code: 'INGENIEUR', label: 'Engineering' }));
    api.deleteCycle.and.returnValue(of(undefined));
    api.updateCurriculumSemester.and.returnValue(of({ ...STRUCTURE.semesters[0], label: 'Semester 1' }));

    await TestBed.configureTestingModule({
      imports: [ProgramsComponent],
      providers: [
        provideRouter([]),
        { provide: AcademicStructureApi, useValue: api },
        { provide: ThemeService, useValue: { schoolTag: signal('SJI') } }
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

  it('creates, updates and deletes a cycle', () => {
    component.openCreateCycle();
    component.cycleCode.set(' licence ');
    component.cycleLabel.set('Bachelor');
    component.submitCycle();
    expect(api.createCycle).toHaveBeenCalledWith(1, 'LICENCE', 'Bachelor');   // code upper-cased and trimmed

    component.openEditCycle(STRUCTURE.cycles[0]);
    component.cycleLabel.set('Engineering');
    component.submitCycle();
    expect(api.updateCycle).toHaveBeenCalledWith(10, 'INGENIEUR', 'Engineering');

    component.askDelete('cycle', 10, 'Engineering');
    component.confirmDelete();
    expect(api.deleteCycle).toHaveBeenCalledWith(10);
  });

  it('does not send a cycle without a valid code or a name', () => {
    component.openCreateCycle();
    component.cycleCode.set('bad code!');
    component.cycleLabel.set('Bachelor');
    component.submitCycle();
    expect(api.createCycle).not.toHaveBeenCalled();
    expect(component.formError()).toBeTruthy();

    component.cycleCode.set('LICENCE');
    component.cycleLabel.set('  ');
    component.submitCycle();
    expect(api.createCycle).not.toHaveBeenCalled();
  });

  it('lists the curriculum semesters and renames one', () => {
    expect(component.semesters().length).toBe(2);
    const groups = component.semesterGroups();
    expect(groups.length).toBe(1);                       // one card per level
    expect(groups[0].levelLabel).toBe('Level 1');
    expect(groups[0].items.map((s) => s.number)).toEqual([1, 2]);

    component.openEditSemester(STRUCTURE.semesters[0]);
    expect(component.semesterNumber()).toBe(1);
    component.semesterLabel.set('  Semester 1 ');
    component.submitSemester();
    expect(api.updateCurriculumSemester).toHaveBeenCalledWith(50, 'Semester 1');
    expect(component.dialog()).toBeNull();
  });

  it('keeps the dialog open and shows the server message when a rename is refused', () => {
    api.updateCurriculumSemester.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { message: "Semester 'S2' already exists in SJI" } }))
    );
    component.openEditSemester(STRUCTURE.semesters[0]);
    component.semesterLabel.set('S2');
    component.submitSemester();
    expect(component.dialog()).toBe('semester');
    expect(component.formError()).toContain('already exists');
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
