/** Role codes of the identity module (table `role`). */
export type Role = 'ADMIN' | 'GESTIONNAIRE' | 'JURY' | 'PRESIDENT' | 'AUDITEUR';

export const ROLES: Role[] = ['ADMIN', 'GESTIONNAIRE', 'JURY', 'PRESIDENT', 'AUDITEUR'];

/** Roles that work on the web platform (decision D10). The jury roles use the Delibero mobile app. */
export const WEB_ROLES: Role[] = ['ADMIN', 'GESTIONNAIRE', 'AUDITEUR'];

/** Translation key of each role name (actor names of the analysis and design documents). */
export const ROLE_KEYS: Record<Role, string> = {
  ADMIN: 'role.ADMIN',
  GESTIONNAIRE: 'role.GESTIONNAIRE',
  JURY: 'role.JURY',
  PRESIDENT: 'role.PRESIDENT',
  AUDITEUR: 'role.AUDITEUR'
};

/** Where each role works (D10): web for Administrator, Academic Officer, Auditor; mobile for the jury. */
export const ROLE_ACCESS: Record<Role, 'web' | 'mobile'> = {
  ADMIN: 'web',
  GESTIONNAIRE: 'web',
  JURY: 'mobile',
  PRESIDENT: 'mobile',
  AUDITEUR: 'web'
};

/** "web", "mobile" or "both" for a person with several roles. */
export function accessOf(roles: Role[]): 'web' | 'mobile' | 'both' {
  const web = roles.some((r) => ROLE_ACCESS[r] === 'web');
  const mobile = roles.some((r) => ROLE_ACCESS[r] === 'mobile');
  return web && mobile ? 'both' : mobile ? 'mobile' : 'web';
}
