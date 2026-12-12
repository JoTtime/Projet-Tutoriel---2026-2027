import { Role } from './role.model';
import { SchoolCode } from './school.model';

/** A platform account. People sign in with their e-mail address (decision D6 bis). */
export interface UserAccount {
  id: number;
  /** Account login: the e-mail address unless the account was created with a separate login. */
  login: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  schools: SchoolCode[];
  active: boolean;
  /** ISO date of the last sign-in, null when the person has never signed in. */
  lastSignInAt: string | null;
  /** True while the person still uses a temporary password. */
  mustChangePassword: boolean;
}

export interface UserAccountDraft {
  email: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  schools: SchoolCode[];
}

/**
 * An account just created. Its random temporary password is only e-mailed to the person: the
 * Administrator never sees it (A3). When emailSent is false, correct the address if needed and reset the password.
 */
export interface CreatedAccount {
  user: UserAccount;
  /** The temporary password was e-mailed to the user. */
  emailSent: boolean;
}

/** Result of a password reset (the new password is only e-mailed). */
export interface PasswordReset {
  emailSent: boolean;
}

/** One row of the "Import users" preview (UC-03). The backend reads the file (.xlsx, .xls or .csv). */
export interface UserImportRow {
  line: number;
  firstName: string;
  lastName: string;
  email: string;
  roles: string;
  schools: string;
  /** What is wrong with the row, as written by the backend; null when the row is ready. */
  error: string | null;
}

export interface UserImportPreview {
  /** Kept to send the same file again once the Administrator confirms. */
  file: File;
  fileName: string;
  rows: UserImportRow[];
}

/** One imported account: whether its temporary password was e-mailed (it is never shown). */
export interface ImportedAccount {
  line: number;
  name: string;
  email: string;
  emailSent: boolean;
}

export interface UserImportResult {
  createdCount: number;
  rejectedCount: number;
  accounts: ImportedAccount[];
}
