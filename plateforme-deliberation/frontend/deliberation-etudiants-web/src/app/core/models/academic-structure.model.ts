export interface SchoolOption {
  id: number;
  code: string;
  label: string;
}

export interface CycleOption {
  id: number;
  schoolId: number;
  schoolCode: string;
  code: string;
  label: string;
}

export interface ProgrammeOption {
  id: number;
  schoolId: number;
  schoolCode: string;
  label: string;
}

export interface SpecialisationOption {
  id: number;
  programmeId: number;
  programmeLabel: string;
  schoolCode: string;
  label: string;
}

export interface CohortRecord {
  id: number;
  label: string;
  schoolCode: string;
  cycleId: number;
  cycleCode: string;
  cycleLabel: string;
  programmeId: number | null;
  programmeLabel: string | null;
  specialisationId: number | null;
  specialisationLabel: string | null;
  level: number;
}

export interface LevelOption {
  id: number;
  schoolId: number;
  schoolCode: string;
  number: number;
  label: string;
}

export interface AcademicStructure {
  schools: SchoolOption[];
  cycles: CycleOption[];
  programmes: ProgrammeOption[];
  specialisations: SpecialisationOption[];
  levels: LevelOption[];
  cohorts: CohortRecord[];
}
