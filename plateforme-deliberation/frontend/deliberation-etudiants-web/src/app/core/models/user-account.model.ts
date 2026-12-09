import { Role } from './role.model';
import { SchoolCode } from './school.model';

/** A platform account. People sign in with their e-mail address (decision D6 bis). */
export interface UserAccount {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  schools: SchoolCode[];
  active: boolean;
  /** ISO date of the last sign-in, null when the person has never signed in. */
  lastSignInAt: string | null;
}

export interface UserAccountDraft {
  email: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  schools: SchoolCode[];
}

/** One row of the "Import users from Excel" preview (UC-03). The backend reads the file. */
export interface UserImportRow {
  line: number;
  firstName: string;
  lastName: string;
  email: string;
  roles: string;
  schools: string;
  /** Translation key of the problem, null when the row is ready. */
  error: string | null;
}

export interface UserImportPreview {
  fileName: string;
  rows: UserImportRow[];
}
