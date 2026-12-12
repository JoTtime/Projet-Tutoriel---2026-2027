import { Role } from '../models/role.model';

/**
 * Roles allowed in each business area of the web platform, following the permission matrix of the
 * design (Table 7). The jury works on the mobile app (D10). The server enforces the same matrix
 * (permissions loaded from the role_permission table); this list only hides what a role cannot use.
 *  - administration: MANAGE_USERS, MANAGE_REFERENCE_DATA, MANAGE_RULES            -> Administrator
 *  - academic, deliberation, resits: IMPORT_MARKS, CORRECT_MARK, ENTER_RESIT,
 *    OPEN_DELIBERATION, RUN_PRE_DELIBERATION                                       -> Academic Officer
 *  - reports: VIEW_STATISTICS (everybody); pv: GENERATE_PV                         -> Academic Officer
 *  - audit: VIEW_AUDIT                                                              -> Auditor
 */
export const ACCESS = {
  administration: ['ADMIN'],
  academic: ['GESTIONNAIRE'],
  deliberation: ['GESTIONNAIRE'],
  resits: ['GESTIONNAIRE'],
  reports: ['ADMIN', 'GESTIONNAIRE', 'AUDITEUR'],
  pv: ['GESTIONNAIRE'],
  audit: ['AUDITEUR']
} satisfies Record<string, Role[]>;
