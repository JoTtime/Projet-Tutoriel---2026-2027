package cm.saintjean.deliberation.security;

/**
 * Permissions of the platform (design, Table 7). Which role holds which permission is DATA: table
 * {@code role_permission}, seeded by migration V8 and loaded with the roles. This enumeration only
 * names the permissions so that the code does not repeat string literals.
 * Use in controllers: {@code @PreAuthorize("@access.can('MANAGE_USERS')")} (see AccessControlService).
 */
public enum Permission {
    MANAGE_USERS,
    MANAGE_ROLES,
    MANAGE_REFERENCE_DATA,
    MANAGE_RULES,
    IMPORT_MARKS,
    CORRECT_MARK,
    ENTER_RESIT,
    OPEN_DELIBERATION,
    RUN_PRE_DELIBERATION,
    VIEW_STUDENT_FILE,
    SET_THRESHOLD,
    ADJUST_PARAMETERS,
    DECIDE,
    CLOSE,
    REQUEST_REOPENING,
    EXECUTE_REOPENING,
    GENERATE_PV,
    VIEW_STATISTICS,
    VIEW_AUDIT,
    VIEW_ARCHIVES
}
