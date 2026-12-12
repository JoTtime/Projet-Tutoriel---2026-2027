package cm.saintjean.deliberation.identity.entity;

import java.util.Collection;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * The five roles of the platform (codes stored in the {@code role} table) with the client each role
 * works on (NFR-11: web for the Administrator, Academic Officer and Auditor; mobile for the jury),
 * the landing route of each role and the menu entries the clients display.
 * The landing routes are REAL routes of the clients: the web app has /administration, /academic and /audit,
 * the mobile app has /tabs/home. They are the single source of truth: the clients do not keep their own table.
 * The declaration order is the priority used when a user holds several roles.
 */
public enum RoleCode {

    ADMIN(ClientType.WEB, "/administration",
        List.of("users", "academic-years", "programmes", "validation-parameters", "passage-rules")),
    PRESIDENT(ClientType.MOBILE, "/tabs/home",
        List.of("deliberations", "borderline-cases", "closure", "statistics")),
    JURY(ClientType.MOBILE, "/tabs/home",
        List.of("deliberations", "student-files", "decisions")),
    GESTIONNAIRE(ClientType.WEB, "/academic",
        List.of("import-marks", "pre-deliberation", "reports")),
    AUDITEUR(ClientType.WEB, "/audit",
        List.of("results", "audit-trail", "archives"));

    private final ClientType client;
    private final String dashboardPath;
    private final List<String> menu;

    RoleCode(ClientType client, String dashboardPath, List<String> menu) {
        this.client = client;
        this.dashboardPath = dashboardPath;
        this.menu = menu;
    }

    public ClientType getClient() {
        return client;
    }

    public String getDashboardPath() {
        return dashboardPath;
    }

    public List<String> getMenu() {
        return menu;
    }

    public static Optional<RoleCode> of(String code) {
        if (code == null) {
            return Optional.empty();
        }
        for (RoleCode value : values()) {
            if (value.name().equalsIgnoreCase(code.trim())) {
                return Optional.of(value);
            }
        }
        return Optional.empty();
    }

    /** Role with the highest priority among the given codes. */
    public static Optional<RoleCode> primary(Collection<String> codes) {
        for (RoleCode value : values()) {
            for (String code : codes) {
                if (value.name().equalsIgnoreCase(code)) {
                    return Optional.of(value);
                }
            }
        }
        return Optional.empty();
    }

    /** Highest-priority role among the given codes that works on the given client. */
    public static Optional<RoleCode> primary(Collection<String> codes, ClientType client) {
        for (RoleCode value : values()) {
            if (value.client != client) {
                continue;
            }
            for (String code : codes) {
                if (value.name().equalsIgnoreCase(code)) {
                    return Optional.of(value);
                }
            }
        }
        return Optional.empty();
    }

    /** Clients a person may sign in from: the union of the clients of the roles held (A1, allowedClients). */
    public static Set<ClientType> allowedClients(Collection<String> codes) {
        Set<ClientType> clients = EnumSet.noneOf(ClientType.class);
        for (String code : codes) {
            of(code).ifPresent(role -> clients.add(role.client));
        }
        return clients;
    }

    /**
     * The role codes held plus the roles they include: the Jury Chair includes the Jury Member
     * (design, section 5.1), so a check on JURY also lets the chair in.
     */
    public static Set<String> withImplied(Collection<String> codes) {
        Set<String> all = new LinkedHashSet<>();
        for (String code : codes) {
            String normalized = code == null ? "" : code.trim().toUpperCase();
            all.add(normalized);
            if (PRESIDENT.name().equals(normalized)) {
                all.add(JURY.name());
            }
        }
        return all;
    }
}
