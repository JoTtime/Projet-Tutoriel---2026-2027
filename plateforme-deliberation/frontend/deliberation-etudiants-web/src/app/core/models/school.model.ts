/** Main colour of a school's interface, stored in the database (table `ecole`, PB-64). */
export type SchoolColor = 'BLUE' | 'RED' | 'GREEN' | 'TEAL' | 'ORANGE' | 'PLUM';

export const SCHOOL_COLORS: readonly SchoolColor[] = ['BLUE', 'RED', 'GREEN', 'TEAL', 'ORANGE', 'PLUM'];

/** School code stored in the database (table `ecole`, 2 to 10 characters). */
export type SchoolCode = string;

/** One school returned by GET /api/v1/me/schools. */
export interface MySchool {
  id: number;
  code: string;
  label: string;
  active: boolean;
  color: SchoolColor;
  logo: string | null;
}

/** Response of GET /api/v1/me/schools. */
export interface MySchools {
  everySchool: boolean;
  schools: MySchool[];
}

/** Counts of configuration items copied from another school at creation time. */
export interface SchoolCopySummary {
  cycles: number;
  levels: number;
  programmes: number;
  specialisations: number;
  parameters: number;
  rules: number;
  roles: number;
}

/** Full school record returned by /api/v1/schools. */
export interface SchoolInfo {
  id: number;
  code: string;
  label: string;
  active: boolean;
  color: SchoolColor;
  emailDomain: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  logo: string | null;
  programmes: number;
  cohorts: number;
  exclusiveUsers: number;
  editable: boolean;
  copySummary: SchoolCopySummary | null;
}

/** Payload sent when creating or editing a school. */
export interface SchoolDraft {
  code: string;
  label: string;
  color: SchoolColor;
  emailDomain: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  copyFromId?: number | null;
}
