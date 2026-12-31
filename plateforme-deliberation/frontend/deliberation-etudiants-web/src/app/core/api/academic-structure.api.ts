import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  AcademicStructure,
  CohortRecord,
  CurriculumSemester,
  CycleOption,
  LevelOption,
  ProgrammeOption,
  SpecialisationOption
} from '../models/academic-structure.model';

export interface CohortPayload {
  label: string;
  cycleId: number;
  programmeId: number;
  specialisationId: number | null;
  level: number;
}

@Injectable({ providedIn: 'root', useFactory: () => inject(HttpAcademicStructureApi) })
export abstract class AcademicStructureApi {
  abstract getStructure(schoolCode?: string): Observable<AcademicStructure>;
  abstract createCycle(schoolId: number, code: string, label: string): Observable<CycleOption>;
  abstract updateCycle(id: number, code: string, label: string): Observable<CycleOption>;
  abstract deleteCycle(id: number): Observable<void>;
  abstract updateCurriculumSemester(id: number, label: string): Observable<CurriculumSemester>;
  abstract createProgramme(schoolId: number, label: string): Observable<ProgrammeOption>;
  abstract updateProgramme(id: number, label: string): Observable<ProgrammeOption>;
  abstract deleteProgramme(id: number): Observable<void>;
  abstract createSpecialisation(programmeId: number, label: string): Observable<SpecialisationOption>;
  abstract updateSpecialisation(id: number, programmeId: number, label: string): Observable<SpecialisationOption>;
  abstract deleteSpecialisation(id: number): Observable<void>;
  abstract createLevel(schoolId: number, number: number, label: string): Observable<LevelOption>;
  abstract updateLevel(id: number, number: number, label: string): Observable<LevelOption>;
  abstract deleteLevel(id: number): Observable<void>;
  abstract createCohort(payload: CohortPayload): Observable<CohortRecord>;
  abstract updateCohort(id: number, payload: CohortPayload): Observable<CohortRecord>;
  abstract deleteCohort(id: number): Observable<void>;
}

interface BackendCycle {
  id: number;
  ecoleId: number;
  ecoleCode: string;
  code: string;
  libelle: string;
}

interface BackendSemester {
  id: number;
  levelId: number;
  ecoleId: number;
  ecoleCode: string;
  levelNumber: number;
  levelLibelle: string;
  rang: number;
  numero: number;
  libelle: string;
}

interface BackendStructure {
  schools: { id: number; code: string; libelle: string }[];
  cycles: BackendCycle[];
  programmes: { id: number; ecoleId: number; ecoleCode: string; libelle: string }[];
  specialisations: { id: number; filiereId: number; filiereLibelle: string; ecoleCode: string; libelle: string }[];
  levels: { id: number; ecoleId: number; ecoleCode: string; numero: number; libelle: string }[];
  cohorts: {
    id: number;
    libelle: string;
    ecoleCode: string;
    cycleId: number;
    cycleCode: string;
    cycleLibelle: string;
    filiereId: number | null;
    filiereLibelle: string | null;
    specialiteId: number | null;
    specialiteLibelle: string | null;
    niveau: number;
  }[];
  semesters?: BackendSemester[];
}

@Injectable({ providedIn: 'root' })
export class HttpAcademicStructureApi extends AcademicStructureApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/academic-structure`;

  getStructure(schoolCode?: string): Observable<AcademicStructure> {
    let params = new HttpParams();
    if (schoolCode) {
      params = params.set('ecoleCode', schoolCode);
    }
    return this.http.get<BackendStructure>(this.url, { params }).pipe(
      map((res) => ({
        schools: res.schools.map((s) => ({ id: s.id, code: s.code, label: s.libelle })),
        cycles: res.cycles.map(toCycle),
        programmes: res.programmes.map(toProgramme),
        specialisations: res.specialisations.map(toSpecialisation),
        levels: (res.levels ?? []).map(toLevel),
        cohorts: res.cohorts.map(toCohort),
        semesters: (res.semesters ?? []).map(toSemester)
      }))
    );
  }

  createCycle(schoolId: number, code: string, label: string): Observable<CycleOption> {
    return this.http
      .post<BackendCycle>(`${this.url}/cycles`, { ecoleId: schoolId, code: code.trim(), libelle: label.trim() })
      .pipe(map(toCycle));
  }

  updateCycle(id: number, code: string, label: string): Observable<CycleOption> {
    return this.http
      .put<BackendCycle>(`${this.url}/cycles/${id}`, { code: code.trim(), libelle: label.trim() })
      .pipe(map(toCycle));
  }

  deleteCycle(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/cycles/${id}`);
  }

  updateCurriculumSemester(id: number, label: string): Observable<CurriculumSemester> {
    return this.http
      .put<BackendSemester>(`${this.url}/curriculum-semesters/${id}`, { libelle: label.trim() })
      .pipe(map(toSemester));
  }

  createProgramme(schoolId: number, label: string): Observable<ProgrammeOption> {
    return this.http
      .post<BackendStructure['programmes'][number]>(`${this.url}/programmes`, {
        ecoleId: schoolId,
        libelle: label.trim()
      })
      .pipe(map(toProgramme));
  }

  updateProgramme(id: number, label: string): Observable<ProgrammeOption> {
    return this.http
      .put<BackendStructure['programmes'][number]>(`${this.url}/programmes/${id}`, {
        libelle: label.trim()
      })
      .pipe(map(toProgramme));
  }

  deleteProgramme(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/programmes/${id}`);
  }

  createSpecialisation(programmeId: number, label: string): Observable<SpecialisationOption> {
    return this.http
      .post<BackendStructure['specialisations'][number]>(`${this.url}/specialisations`, {
        filiereId: programmeId,
        libelle: label.trim()
      })
      .pipe(map(toSpecialisation));
  }

  updateSpecialisation(id: number, programmeId: number, label: string): Observable<SpecialisationOption> {
    return this.http
      .put<BackendStructure['specialisations'][number]>(`${this.url}/specialisations/${id}`, {
        filiereId: programmeId,
        libelle: label.trim()
      })
      .pipe(map(toSpecialisation));
  }

  deleteSpecialisation(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/specialisations/${id}`);
  }

  createLevel(schoolId: number, number: number, label: string): Observable<LevelOption> {
    return this.http
      .post<BackendStructure['levels'][number]>(`${this.url}/levels`, {
        ecoleId: schoolId,
        numero: number,
        libelle: label.trim()
      })
      .pipe(map(toLevel));
  }

  updateLevel(id: number, number: number, label: string): Observable<LevelOption> {
    return this.http
      .put<BackendStructure['levels'][number]>(`${this.url}/levels/${id}`, {
        numero: number,
        libelle: label.trim()
      })
      .pipe(map(toLevel));
  }

  deleteLevel(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/levels/${id}`);
  }

  createCohort(payload: CohortPayload): Observable<CohortRecord> {
    return this.http
      .post<BackendStructure['cohorts'][number]>(`${this.url}/cohorts`, toCohortBody(payload))
      .pipe(map(toCohort));
  }

  updateCohort(id: number, payload: CohortPayload): Observable<CohortRecord> {
    return this.http
      .put<BackendStructure['cohorts'][number]>(`${this.url}/cohorts/${id}`, toCohortBody(payload))
      .pipe(map(toCohort));
  }

  deleteCohort(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/cohorts/${id}`);
  }
}

function toCohortBody(payload: CohortPayload) {
  return {
    libelle: payload.label.trim(),
    cycleId: payload.cycleId,
    filiereId: payload.programmeId,
    specialiteId: payload.specialisationId,
    niveau: payload.level
  };
}

function toCycle(c: BackendCycle): CycleOption {
  return { id: c.id, schoolId: c.ecoleId, schoolCode: c.ecoleCode, code: c.code, label: c.libelle };
}

function toSemester(s: BackendSemester): CurriculumSemester {
  return {
    id: s.id,
    levelId: s.levelId,
    schoolId: s.ecoleId,
    schoolCode: s.ecoleCode,
    levelNumber: s.levelNumber,
    levelLabel: s.levelLibelle,
    rank: s.rang,
    number: s.numero,
    label: s.libelle
  };
}

function toProgramme(p: BackendStructure['programmes'][number]): ProgrammeOption {
  return { id: p.id, schoolId: p.ecoleId, schoolCode: p.ecoleCode, label: p.libelle };
}

function toSpecialisation(s: BackendStructure['specialisations'][number]): SpecialisationOption {
  return {
    id: s.id,
    programmeId: s.filiereId,
    programmeLabel: s.filiereLibelle,
    schoolCode: s.ecoleCode,
    label: s.libelle
  };
}

function toLevel(l: BackendStructure['levels'][number]): LevelOption {
  return { id: l.id, schoolId: l.ecoleId, schoolCode: l.ecoleCode, number: l.numero, label: l.libelle };
}

function toCohort(c: BackendStructure['cohorts'][number]): CohortRecord {
  return {
    id: c.id,
    label: c.libelle,
    schoolCode: c.ecoleCode,
    cycleId: c.cycleId,
    cycleCode: c.cycleCode,
    cycleLabel: c.cycleLibelle,
    programmeId: c.filiereId,
    programmeLabel: c.filiereLibelle,
    specialisationId: c.specialiteId,
    specialisationLabel: c.specialiteLibelle,
    level: c.niveau
  };
}
