/**
 * What a person may do. Which role gives which permission is chosen on the Roles page (PB-63); the names are
 * those of the backend (enum Permission).
 */
export type Permission =
  | 'MANAGE_USERS'
  | 'MANAGE_ROLES'
  | 'MANAGE_SCHOOLS'
  | 'MANAGE_REFERENCE_DATA'
  | 'MANAGE_RULES'
  | 'IMPORT_MARKS'
  | 'CORRECT_MARK'
  | 'ENTER_RESIT'
  | 'OPEN_DELIBERATION'
  | 'RUN_PRE_DELIBERATION'
  | 'VIEW_STUDENT_FILE'
  | 'SET_THRESHOLD'
  | 'ADJUST_PARAMETERS'
  | 'DECIDE'
  | 'CLOSE'
  | 'REQUEST_REOPENING'
  | 'EXECUTE_REOPENING'
  | 'GENERATE_PV'
  | 'VIEW_STATISTICS'
  | 'VIEW_AUDIT'
  | 'VIEW_ARCHIVES';
