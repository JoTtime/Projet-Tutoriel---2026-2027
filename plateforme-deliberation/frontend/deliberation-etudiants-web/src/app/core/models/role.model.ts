/**
 * Code of a role (table `role`). Roles are data: the default ones and those that each school creates on the Roles
 * page (PB-63). Never compare a code to decide what a person may do: ask AuthService.can(...) with a permission.
 */
export type Role = string;
