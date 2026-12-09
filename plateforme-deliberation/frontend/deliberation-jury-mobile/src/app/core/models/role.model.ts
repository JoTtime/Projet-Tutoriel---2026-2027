/** Role codes of the identity module (same as the web app). */
export type Role = 'ADMIN' | 'GESTIONNAIRE' | 'JURY' | 'PRESIDENT' | 'AUDITEUR';

/** Translation key of each role name. */
export const ROLE_KEYS: Record<Role, string> = {
  ADMIN: 'role.ADMIN',
  GESTIONNAIRE: 'role.GESTIONNAIRE',
  JURY: 'role.JURY',
  PRESIDENT: 'role.PRESIDENT',
  AUDITEUR: 'role.AUDITEUR'
};

/** Roles allowed in the mobile app (decision D10): the Jury Member and the Jury Chair. */
export const MOBILE_ROLES: Role[] = ['JURY', 'PRESIDENT'];
