/** How a resit mark is used (ResitMode of the design document). */
export type ResitMode = 'REPLACE' | 'BEST';

/** The validation parameters the Jury Chair may change (D11). */
export interface ValidationParameters {
  compensationEnabled: boolean;
  /** Minimum UE mark for compensation (CPC), on 20. */
  compensationFloor: number;
  /** An EC mark strictly below this value is eliminatory, on 20. */
  eliminationMark: number;
  passMark: number;
  /** Minimum semester GPA (MGP), on 4. */
  minSemesterGpa: number;
  resitMode: ResitMode;
}

/** School settings, set by the Administrator only (read only in the app). */
export interface SchoolSettings {
  schoolName: string;
  debtsForRepeaters: boolean;
  maxThresholdMargin: number;
  minJuryMembers: number;
  gpaScale: string;
}

/** One version of the parameter set. Every change archives the previous version. */
export interface ParameterVersion {
  version: number;
  parameters: ValidationParameters;
  changedBy: string;
  changedAt: string;
  /** Translation key or free text written by the chair. */
  reason: string;
}

export interface SessionParameters {
  sessionId: number;
  current: ParameterVersion;
  /** Archived versions, newest first. */
  history: ParameterVersion[];
  school: SchoolSettings;
}
