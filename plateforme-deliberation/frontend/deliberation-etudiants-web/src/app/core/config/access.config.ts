import { Role } from '../models/role.model';

/** Roles allowed in each business area of the web platform (D10: the jury works on the mobile app). */
export const ACCESS = {
  administration: ['ADMIN'],
  academic: ['ADMIN', 'GESTIONNAIRE'],
  deliberation: ['ADMIN', 'GESTIONNAIRE'],
  resits: ['ADMIN', 'GESTIONNAIRE'],
  reports: ['ADMIN', 'GESTIONNAIRE', 'AUDITEUR'],
  audit: ['ADMIN', 'AUDITEUR']
} satisfies Record<string, Role[]>;
