import { Permission } from './permission.model';

/** A role as managed on the Roles page (PB-63). Roles are data: shared by every school, or owned by one school. */
export interface RoleInfo {
  id: number;
  /** Never changes, even when the role is renamed. */
  code: string;
  label: string;
  /** The app its holders sign in to. */
  client: 'WEB' | 'MOBILE';
  /** A deactivated role gives no permission and is no longer given to anyone. */
  active: boolean;
  /** Code of the school that owns the role, null when every school shares it. */
  school: string | null;
  permissions: Permission[];
  /** Accounts that hold the role. */
  users: number;
  /** False, for someone who does not manage every school, on the shared roles and on his or her own role. */
  editable: boolean;
}

export interface RoleDraft {
  label: string;
  permissions: Permission[];
}

/** The permissions to tick, in the groups of the form. */
export interface PermissionGroup {
  area: string;
  permissions: Permission[];
  /** Those the signed-in person may give to a role. */
  grantable: Permission[];
}
