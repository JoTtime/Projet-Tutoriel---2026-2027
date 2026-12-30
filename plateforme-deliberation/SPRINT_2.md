# Sprint 2 - Group A: Configuration

What was built for each backlog item, why, where it is in the code, and how to check it.
This file is updated at the end of every backlog item.

| Item | Title | Points | Branch | State |
|---|---|---|---|---|
| PB-02 | Permissions instead of fixed roles | 5 | `feature/PB-02-permissions` | Merge request open |
| PB-63 | Create roles and choose permissions | 8 | `feature/PB-63-roles` | In progress |
| PB-64 | Create and configure schools | 5 | | To do |
| PB-04 | Assign roles and schools to users | 3 | | To do |
| PB-06 | Audit log | 5 | | To do |

**Database migrations of this group:** V16 (PB-02).

---

## PB-02 - Permissions instead of fixed roles

> As an administrator, I want every screen and operation protected by permissions so that users only do what
> their roles allow.

### The idea

Each operation of the server is a door, and a permission is its key. A role is only a set of keys.
Before, part of the rules looked at the **name** of the role ("is this person ADMIN?"), so a new role could never
work without changing the code. Now the server only asks "does this person hold the permission?", and the
permissions of each role are rows of the table `role_permission`.

Nothing changes on the screens: PB-02 is about the server.

### What changed

| # | Commit | Change | Why |
|---|---|---|---|
| 1 | `5a91ca0` | `AccessDenialAudit` writes every refused action (403) in `audit_log`, with the action `SECURITY_VIOLATION` | A refusal left no trace |
| 2 | `92025b9` | `AccessControlService`, the one service that answers "may this user do that?" | The checks were written in several ways |
| 3 | `b01f1d0` | The controllers and `DeliberationService` use it: `@PreAuthorize("@access.can('MANAGE_USERS')")` | One way to check, everywhere |
| 4 | `481d562` | Reading the academic years requires `VIEW_STATISTICS` or `MANAGE_REFERENCE_DATA` | Four operations were open to any signed-in user |
| 5 | `30cc84c` | **Migration V16**: the table `role` gets `client`, `page_accueil`, `menu` and `priorite` | These values were written in the Java code |
| 6 | `4e7e20c` | Sign-in, dashboard and profile read them from the database | A role can work without being known by the code |
| 7 | `2aaceed` | The "is ADMIN" checks become "holds `MANAGE_USERS`"; `RoleCode.java` is deleted | No role name left in the code |
| 8 | `241a0e3` | `PermissionRulesTest` fails if an operation has no permission or if a role name comes back | Protects the rules in the future |

### Adding an operation later

1. Pick the permission in `security/Permission.java` (or add one, with a migration that gives it to a role).
2. Put `@PreAuthorize("@access.can('THE_PERMISSION')")` on the controller method.
3. Run the tests: `PermissionRulesTest` tells you if something is missing.

### Acceptance criteria

| Criterion | How it is checked |
|---|---|
| Each operation requires a named permission | `PermissionRulesTest.everyOperationRequiresAPermission`. Nine operations have none, on purpose: signing in and out, password reset, own profile, dashboard |
| One service checks the permissions of the user's roles | `PermissionRulesTest.everyRuleGoesThroughTheServiceWithExistingPermissions` |
| No role name is written in the code | `PermissionRulesTest.noRoleNameIsWrittenInTheCode`. Only `DevDataInitializer` (demo accounts) is left out |
| Without the permission: error 403, logged | `AccessDenialAuditTest`, and by hand with the steps below |

### See it yourself

1. Start the backend and open `http://localhost:8080/swagger-ui.html`.
2. `POST /api/v1/auth/login` with the demo account `auditeur.sji` (SETUP.md, section 5.9) and `"client": "WEB"`.
3. Copy the `accessToken`, click **Authorize** and paste it.
4. `GET /api/v1/users` answers **403**: an auditor may not manage users.
5. In the database, the refusal is the last line of the log:

```sql
SELECT cree_le, action, nouvelle_valeur FROM audit_log ORDER BY id DESC LIMIT 5;
```

---
