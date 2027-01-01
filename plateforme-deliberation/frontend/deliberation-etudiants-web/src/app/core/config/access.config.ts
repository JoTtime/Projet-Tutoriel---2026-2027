import { Permission } from '../models/permission.model';

/**
 * Permissions that open each area of the web platform: holding ONE of them is enough. Which role gives which
 * permission is data (Roles page, PB-63), so no role name appears here. The server checks the same permissions on
 * every operation; this list only hides what a person cannot use.
 */
export const ACCESS = {
  administration: ['MANAGE_USERS', 'MANAGE_ROLES', 'MANAGE_SCHOOLS', 'MANAGE_REFERENCE_DATA', 'MANAGE_RULES'],
  users: ['MANAGE_USERS'],
  roles: ['MANAGE_ROLES'],
  schools: ['MANAGE_SCHOOLS'],
  referenceData: ['MANAGE_REFERENCE_DATA'],
  rules: ['MANAGE_RULES'],
  academic: ['IMPORT_MARKS', 'CORRECT_MARK'],
  import: ['IMPORT_MARKS'],
  resits: ['ENTER_RESIT'],
  deliberation: ['OPEN_DELIBERATION', 'RUN_PRE_DELIBERATION'],
  openDeliberation: ['OPEN_DELIBERATION'],
  years: ['VIEW_STATISTICS'],
  reports: ['VIEW_STATISTICS'],
  pv: ['GENERATE_PV'],
  audit: ['VIEW_AUDIT']
} satisfies Record<string, Permission[]>;
