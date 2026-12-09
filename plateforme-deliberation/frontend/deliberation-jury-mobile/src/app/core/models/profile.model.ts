import { Role } from './role.model';

/** Profile of the signed-in user. Name, e-mail, school and roles are managed by the Administrator. */
export interface JuryProfile {
  email: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  school: string;
}

/** One entry of "My activity" (read-only extract of the audit log). */
export interface ActivityEntry {
  id: number;
  action: string;
  detail: string;
}

/** An Android device where the account signed in. */
export interface TrustedDevice {
  id: number;
  name: string;
  lastSeen: string;
  current: boolean;
}
