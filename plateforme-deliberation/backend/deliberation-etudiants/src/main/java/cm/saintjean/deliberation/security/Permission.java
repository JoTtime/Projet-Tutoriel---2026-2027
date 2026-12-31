package cm.saintjean.deliberation.security;

/**
 * Permissions of the platform (design, Table 7). Which role holds which permission is DATA: table
 * {@code role_permission}, seeded by migration V8 and changed from the Roles page (PB-63). This enumeration only
 * names the permissions so that the code does not repeat string literals.
 * Use in controllers: {@code @PreAuthorize("@access.can('MANAGE_USERS')")} (see AccessControlService).
 */
public enum Permission {
    MANAGE_USERS(Area.ADMINISTRATION),
    MANAGE_ROLES(Area.ADMINISTRATION),
    MANAGE_SCHOOLS(Area.ADMINISTRATION),
    MANAGE_REFERENCE_DATA(Area.ADMINISTRATION),
    MANAGE_RULES(Area.ADMINISTRATION),
    IMPORT_MARKS(Area.MARKS),
    CORRECT_MARK(Area.MARKS),
    ENTER_RESIT(Area.MARKS),
    OPEN_DELIBERATION(Area.DELIBERATION),
    RUN_PRE_DELIBERATION(Area.DELIBERATION),
    VIEW_STUDENT_FILE(Area.DELIBERATION),
    SET_THRESHOLD(Area.DELIBERATION),
    ADJUST_PARAMETERS(Area.DELIBERATION),
    DECIDE(Area.DELIBERATION),
    CLOSE(Area.DELIBERATION),
    REQUEST_REOPENING(Area.DELIBERATION),
    EXECUTE_REOPENING(Area.DELIBERATION),
    GENERATE_PV(Area.REPORTS),
    VIEW_STATISTICS(Area.REPORTS),
    VIEW_AUDIT(Area.REPORTS),
    VIEW_ARCHIVES(Area.REPORTS);

    /** Groups the permissions on the Roles page. */
    public enum Area { ADMINISTRATION, MARKS, DELIBERATION, REPORTS }

    private final Area area;

    Permission(Area area) {
        this.area = area;
    }

    public Area getArea() {
        return area;
    }
}
