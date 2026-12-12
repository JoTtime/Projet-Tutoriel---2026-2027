import { Role } from './role.model';

/** Profile of the signed-in user. E-mail, school and roles are managed by the Administrator; the person edits only the first and last name. */
export interface JuryProfile {
  email: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  school: string;
}
